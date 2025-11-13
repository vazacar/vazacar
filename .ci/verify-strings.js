#!/usr/bin/env node

/**
 * VAZACAR String Verification Tool
 *
 * Scans codebase for forbidden strings across code, i18n, emails, SEO, etc.
 * Fails CI build if violations are found.
 *
 * Usage:
 *   node .ci/verify-strings.js [--fix] [--severity=error|warning]
 */

const fs = require('fs');
const path = require('path');
const { glob } = require('glob');

// Configuration
const CONFIG_PATH = path.join(__dirname, 'forbidden-strings.json');
const ROOT_DIR = path.resolve(__dirname, '..');

// Colors for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  gray: '\x1b[90m'
};

// Parse CLI arguments
const args = process.argv.slice(2);
const options = {
  fix: args.includes('--fix'),
  minSeverity: args.find(arg => arg.startsWith('--severity='))?.split('=')[1] || 'warning'
};

/**
 * Load and parse configuration
 */
function loadConfig() {
  try {
    const content = fs.readFileSync(CONFIG_PATH, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    console.error(`${colors.red}Error loading configuration:${colors.reset}`, error.message);
    process.exit(1);
  }
}

/**
 * Check if a file matches exception criteria
 */
function isException(filePath, content, rule) {
  if (!rule.exceptions) return false;

  // Check file path exceptions
  if (rule.exceptions.files) {
    const relativePath = path.relative(ROOT_DIR, filePath);
    for (const pattern of rule.exceptions.files) {
      if (matchPattern(relativePath, pattern)) {
        return true;
      }
    }
  }

  // Check context exceptions
  if (rule.exceptions.contexts) {
    for (const context of rule.exceptions.contexts) {
      if (content.includes(context)) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Simple glob pattern matching
 */
function matchPattern(str, pattern) {
  const regexPattern = pattern
    .replace(/\./g, '\\.')
    .replace(/\*\*/g, '.*')
    .replace(/\*/g, '[^/]*')
    .replace(/\?/g, '.');

  const regex = new RegExp(`^${regexPattern}$`);
  return regex.test(str);
}

/**
 * Get file type category
 */
function getFileType(filePath, config) {
  const relativePath = path.relative(ROOT_DIR, filePath);
  const ext = path.extname(filePath);

  for (const [type, typeConfig] of Object.entries(config.file_types)) {
    // Check patterns
    if (typeConfig.patterns) {
      for (const pattern of typeConfig.patterns) {
        if (matchPattern(relativePath, pattern)) {
          return type;
        }
      }
    }

    // Check extensions
    if (typeConfig.extensions && typeConfig.extensions.includes(ext)) {
      return type;
    }
  }

  return 'code'; // Default to code
}

/**
 * Check a single file for violations
 */
function checkFile(filePath, config) {
  const violations = [];

  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const fileType = getFileType(filePath, config);
    const fileTypeConfig = config.file_types[fileType];

    if (!fileTypeConfig || !fileTypeConfig.check_rules) {
      return violations;
    }

    const lines = content.split('\n');

    // Check each rule applicable to this file type
    for (const ruleName of fileTypeConfig.check_rules) {
      const rule = config.rules[ruleName];
      if (!rule) continue;

      // Skip if file is in exceptions
      if (isException(filePath, content, rule)) {
        continue;
      }

      // Check literal strings
      if (rule.strings) {
        for (const forbiddenString of rule.strings) {
          // Check if it's in allowed list
          if (rule.allowed_exact && rule.allowed_exact.includes(forbiddenString)) {
            continue;
          }

          const lowerContent = content.toLowerCase();
          const lowerForbidden = forbiddenString.toLowerCase();

          if (lowerContent.includes(lowerForbidden)) {
            // Find line numbers
            lines.forEach((line, index) => {
              if (line.toLowerCase().includes(lowerForbidden)) {
                violations.push({
                  file: path.relative(ROOT_DIR, filePath),
                  line: index + 1,
                  column: line.toLowerCase().indexOf(lowerForbidden) + 1,
                  rule: ruleName,
                  severity: rule.severity || 'error',
                  message: `Forbidden string found: "${forbiddenString}"`,
                  description: rule.description,
                  content: line.trim()
                });
              }
            });
          }
        }
      }

      // Check patterns (regex)
      if (rule.patterns) {
        for (const pattern of rule.patterns) {
          try {
            const regex = new RegExp(pattern, 'gi');
            lines.forEach((line, index) => {
              const matches = [...line.matchAll(regex)];
              matches.forEach(match => {
                violations.push({
                  file: path.relative(ROOT_DIR, filePath),
                  line: index + 1,
                  column: match.index + 1,
                  rule: ruleName,
                  severity: rule.severity || 'error',
                  message: `Forbidden pattern matched: "${match[0]}"`,
                  description: rule.description,
                  content: line.trim()
                });
              });
            });
          } catch (error) {
            console.warn(`${colors.yellow}Warning: Invalid regex pattern "${pattern}"${colors.reset}`);
          }
        }
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.warn(`${colors.yellow}Warning: Could not read file ${filePath}:${colors.reset}`, error.message);
    }
  }

  return violations;
}

/**
 * Get all files to check
 */
async function getFilesToCheck() {
  const patterns = [
    '**/*.js',
    '**/*.jsx',
    '**/*.ts',
    '**/*.tsx',
    '**/*.py',
    '**/*.go',
    '**/*.java',
    '**/*.php',
    '**/*.rb',
    '**/*.cs',
    '**/*.html',
    '**/*.css',
    '**/*.scss',
    '**/*.vue',
    '**/*.json',
    '**/*.yaml',
    '**/*.yml',
    '**/*.xml',
    '**/*.txt',
    '**/*.md',
    '**/*.mjml',
    '**/*.hbs',
    '**/*.ejs',
    '**/*.pug'
  ];

  const ignore = [
    '**/node_modules/**',
    '**/vendor/**',
    '**/dist/**',
    '**/build/**',
    '**/.git/**',
    '**/coverage/**',
    '**/.next/**',
    '**/.nuxt/**',
    '**/out/**',
    '**/public/assets/**',
    '**/*.min.js',
    '**/*.min.css',
    '**/package-lock.json',
    '**/yarn.lock',
    '**/pnpm-lock.yaml'
  ];

  const files = new Set();

  for (const pattern of patterns) {
    try {
      const matches = await glob(pattern, {
        cwd: ROOT_DIR,
        absolute: true,
        ignore,
        nodir: true
      });
      matches.forEach(file => files.add(file));
    } catch (error) {
      console.warn(`${colors.yellow}Warning: Error globbing pattern "${pattern}"${colors.reset}`);
    }
  }

  return Array.from(files);
}

/**
 * Format violation for display
 */
function formatViolation(violation) {
  const severityColor = violation.severity === 'error' ? colors.red : colors.yellow;
  const severityLabel = violation.severity === 'error' ? 'ERROR' : 'WARN';

  return [
    `${severityColor}${severityLabel}${colors.reset} ${colors.cyan}${violation.file}:${violation.line}:${violation.column}${colors.reset}`,
    `  ${violation.message}`,
    `  ${colors.gray}Rule: ${violation.rule}${colors.reset}`,
    `  ${colors.gray}${violation.description}${colors.reset}`,
    `  ${colors.gray}>${colors.reset} ${violation.content}`,
    ''
  ].join('\n');
}

/**
 * Main execution
 */
async function main() {
  console.log(`${colors.bright}${colors.cyan}VAZACAR String Verification${colors.reset}\n`);

  // Load configuration
  const config = loadConfig();
  console.log(`${colors.green}✓${colors.reset} Configuration loaded from ${CONFIG_PATH}`);

  // Get files to check
  console.log(`${colors.gray}Scanning files...${colors.reset}`);
  const files = await getFilesToCheck();
  console.log(`${colors.green}✓${colors.reset} Found ${files.length} files to check\n`);

  // Check all files
  const allViolations = [];
  let filesChecked = 0;

  for (const file of files) {
    const violations = checkFile(file, config);
    allViolations.push(...violations);
    filesChecked++;

    if (filesChecked % 100 === 0) {
      process.stdout.write(`${colors.gray}Checked ${filesChecked}/${files.length} files...\r${colors.reset}`);
    }
  }

  console.log(`${colors.green}✓${colors.reset} Checked ${filesChecked} files\n`);

  // Filter by severity
  const filteredViolations = allViolations.filter(v => {
    if (options.minSeverity === 'error') {
      return v.severity === 'error';
    }
    return true;
  });

  // Display results
  if (filteredViolations.length === 0) {
    console.log(`${colors.green}${colors.bright}✓ No violations found!${colors.reset}\n`);
    process.exit(0);
  }

  // Group by severity
  const errors = filteredViolations.filter(v => v.severity === 'error');
  const warnings = filteredViolations.filter(v => v.severity === 'warning');

  console.log(`${colors.red}${colors.bright}✗ Found ${filteredViolations.length} violation(s)${colors.reset}`);
  console.log(`  ${errors.length} error(s), ${warnings.length} warning(s)\n`);

  // Display violations
  filteredViolations.forEach(violation => {
    console.log(formatViolation(violation));
  });

  // Summary
  console.log(`${colors.bright}Summary:${colors.reset}`);
  console.log(`  Files checked: ${filesChecked}`);
  console.log(`  Violations found: ${filteredViolations.length}`);
  console.log(`  Errors: ${colors.red}${errors.length}${colors.reset}`);
  console.log(`  Warnings: ${colors.yellow}${warnings.length}${colors.reset}\n`);

  // Exit with error if there are errors
  if (errors.length > 0) {
    console.log(`${colors.red}${colors.bright}Build failed due to forbidden string violations.${colors.reset}\n`);
    process.exit(1);
  }

  if (warnings.length > 0 && options.minSeverity === 'warning') {
    console.log(`${colors.yellow}${colors.bright}Build completed with warnings.${colors.reset}\n`);
    process.exit(1);
  }

  process.exit(0);
}

// Handle errors
process.on('unhandledRejection', (error) => {
  console.error(`${colors.red}Unhandled error:${colors.reset}`, error);
  process.exit(1);
});

// Run if glob is available, otherwise provide fallback instructions
if (typeof glob === 'function') {
  main();
} else {
  console.error(`${colors.red}Error: 'glob' module not found.${colors.reset}`);
  console.log(`\nPlease install dependencies:`);
  console.log(`  npm install glob`);
  console.log(`\nOr use the provided package.json setup.`);
  process.exit(1);
}
