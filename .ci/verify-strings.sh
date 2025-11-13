#!/bin/bash

###############################################################################
# VAZACAR String Verification Tool (Shell Version)
#
# Scans codebase for forbidden strings across code, i18n, emails, SEO, etc.
# Fails CI build if violations are found.
#
# Usage:
#   .ci/verify-strings.sh
###############################################################################

set -euo pipefail

# Colors
RED='\033[0;31m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
CYAN='\033[0;36m'
GRAY='\033[0;90m'
BOLD='\033[1m'
RESET='\033[0m'

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CONFIG_FILE="$SCRIPT_DIR/forbidden-strings.json"

# Counters
TOTAL_FILES=0
TOTAL_VIOLATIONS=0
ERROR_COUNT=0
WARNING_COUNT=0

# Forbidden strings (extracted from config for quick shell implementation)
declare -a COMPETITOR_BRANDS=(
  "mobile\.de"
  "autoscout24"
  "auto-?scout"
  "leboncoin"
  "lacentrale"
  "ebay motors"
  "carvana"
  "vroom"
  "carmax"
  "autotrader"
  "cars\.com"
)

declare -a PLACEHOLDERS=(
  "TODO:"
  "FIXME:"
  "XXX:"
  "HACK:"
  "lorem ipsum"
  "test@test\.com"
  "example@example\.com"
  "changeme"
  "password123"
  "admin123"
)

declare -a WRONG_EMAIL_DOMAINS=(
  "@gmail\.com"
  "@yahoo\.com"
  "@hotmail\.com"
  "@outlook\.com"
)

declare -a CONSOLE_DEBUG=(
  "console\.log\("
  "console\.debug\("
  "console\.trace\("
  "debugger;"
)

declare -a PROFANITY=(
  "fuck"
  "shit"
  "damn"
  "crap"
  "stupid"
  "idiot"
  "dumb"
)

###############################################################################
# Helper Functions
###############################################################################

log_info() {
  echo -e "${GREEN}✓${RESET} $*"
}

log_warn() {
  echo -e "${YELLOW}⚠${RESET} $*"
}

log_error() {
  echo -e "${RED}✗${RESET} $*"
}

log_violation() {
  local severity="$1"
  local file="$2"
  local line="$3"
  local message="$4"
  local content="$5"

  if [[ "$severity" == "ERROR" ]]; then
    echo -e "${RED}${BOLD}ERROR${RESET} ${CYAN}${file}:${line}${RESET}"
    ((ERROR_COUNT++))
  else
    echo -e "${YELLOW}${BOLD}WARN${RESET} ${CYAN}${file}:${line}${RESET}"
    ((WARNING_COUNT++))
  fi

  echo -e "  ${message}"
  echo -e "  ${GRAY}>${RESET} ${content}"
  echo ""

  ((TOTAL_VIOLATIONS++))
}

is_excluded_file() {
  local file="$1"

  # Exclude patterns
  if [[ "$file" =~ node_modules/ ]] || \
     [[ "$file" =~ vendor/ ]] || \
     [[ "$file" =~ \.git/ ]] || \
     [[ "$file" =~ dist/ ]] || \
     [[ "$file" =~ build/ ]] || \
     [[ "$file" =~ coverage/ ]] || \
     [[ "$file" =~ \.next/ ]] || \
     [[ "$file" =~ \.nuxt/ ]] || \
     [[ "$file" =~ /out/ ]] || \
     [[ "$file" =~ public/assets/ ]] || \
     [[ "$file" =~ \.min\. ]] || \
     [[ "$file" =~ package-lock\.json ]] || \
     [[ "$file" =~ yarn\.lock ]] || \
     [[ "$file" =~ pnpm-lock\.yaml ]]; then
    return 0
  fi

  return 1
}

is_test_file() {
  local file="$1"

  if [[ "$file" =~ \.test\. ]] || \
     [[ "$file" =~ \.spec\. ]] || \
     [[ "$file" =~ /test/ ]] || \
     [[ "$file" =~ /tests/ ]] || \
     [[ "$file" =~ /__tests__/ ]]; then
    return 0
  fi

  return 1
}

check_patterns() {
  local file="$1"
  local severity="$2"
  local description="$3"
  shift 3
  local patterns=("$@")

  local rel_file="${file#$ROOT_DIR/}"
  local line_num=0

  while IFS= read -r line; do
    ((line_num++))

    for pattern in "${patterns[@]}"; do
      if echo "$line" | grep -iE "$pattern" > /dev/null 2>&1; then
        local matched=$(echo "$line" | grep -ioE "$pattern" | head -1)
        log_violation "$severity" "$rel_file" "$line_num" "$description: \"$matched\"" "$line"
      fi
    done
  done < "$file"
}

###############################################################################
# Main Checks
###############################################################################

check_file() {
  local file="$1"

  # Skip excluded files
  if is_excluded_file "$file"; then
    return
  fi

  ((TOTAL_FILES++))

  local rel_file="${file#$ROOT_DIR/}"
  local is_test=false

  if is_test_file "$file"; then
    is_test=true
  fi

  # Check competitor brands (always, except in specific comments)
  if ! grep -q "taxonomie mobile.de" "$file" 2>/dev/null; then
    check_patterns "$file" "ERROR" "Competitor brand found" "${COMPETITOR_BRANDS[@]}"
  fi

  # Check placeholders (skip in test files and markdown)
  if ! $is_test && [[ ! "$file" =~ \.md$ ]]; then
    check_patterns "$file" "ERROR" "Placeholder content found" "${PLACEHOLDERS[@]}"
  fi

  # Check wrong email domains (skip in test files)
  if ! $is_test; then
    check_patterns "$file" "ERROR" "Wrong email domain" "${WRONG_EMAIL_DOMAINS[@]}"
  fi

  # Check console debug (warning, skip in tests and specific files)
  if [[ "$file" =~ \.(js|jsx|ts|tsx)$ ]] && \
     ! $is_test && \
     [[ ! "$file" =~ logger\. ]] && \
     [[ ! "$file" =~ scripts/ ]] && \
     [[ ! "$file" =~ tools/ ]]; then
    check_patterns "$file" "WARN" "Debug console statement" "${CONSOLE_DEBUG[@]}"
  fi

  # Check profanity (skip in profanity filter files)
  if [[ ! "$file" =~ profanity-filter ]] && [[ ! "$file" =~ blocked-usernames ]]; then
    check_patterns "$file" "ERROR" "Inappropriate language" "${PROFANITY[@]}"
  fi
}

###############################################################################
# Main Execution
###############################################################################

main() {
  echo -e "${BOLD}${CYAN}VAZACAR String Verification${RESET}\n"

  # Check if config exists
  if [[ -f "$CONFIG_FILE" ]]; then
    log_info "Configuration found at $CONFIG_FILE"
  else
    log_warn "Configuration file not found, using built-in rules"
  fi

  echo -e "${GRAY}Scanning files...${RESET}"

  # Find all relevant files
  local file_count=0
  while IFS= read -r -d '' file; do
    check_file "$file"
    ((file_count++))

    if ((file_count % 50 == 0)); then
      echo -ne "${GRAY}Checked $file_count files...\r${RESET}"
    fi
  done < <(find "$ROOT_DIR" -type f \( \
    -name "*.js" -o \
    -name "*.jsx" -o \
    -name "*.ts" -o \
    -name "*.tsx" -o \
    -name "*.py" -o \
    -name "*.go" -o \
    -name "*.java" -o \
    -name "*.php" -o \
    -name "*.rb" -o \
    -name "*.html" -o \
    -name "*.css" -o \
    -name "*.scss" -o \
    -name "*.vue" -o \
    -name "*.json" -o \
    -name "*.yaml" -o \
    -name "*.yml" -o \
    -name "*.xml" -o \
    -name "*.txt" -o \
    -name "*.md" -o \
    -name "*.mjml" -o \
    -name "*.hbs" -o \
    -name "*.ejs" \
  \) -print0)

  echo -e "\n"
  log_info "Checked $TOTAL_FILES files"

  # Display results
  echo ""
  if ((TOTAL_VIOLATIONS == 0)); then
    echo -e "${GREEN}${BOLD}✓ No violations found!${RESET}\n"
    exit 0
  fi

  log_error "Found $TOTAL_VIOLATIONS violation(s)"
  echo -e "  ${ERROR_COUNT} error(s), ${WARNING_COUNT} warning(s)\n"

  # Summary
  echo -e "${BOLD}Summary:${RESET}"
  echo -e "  Files checked: $TOTAL_FILES"
  echo -e "  Violations found: $TOTAL_VIOLATIONS"
  echo -e "  Errors: ${RED}${ERROR_COUNT}${RESET}"
  echo -e "  Warnings: ${YELLOW}${WARNING_COUNT}${RESET}\n"

  # Exit with error if there are errors
  if ((ERROR_COUNT > 0)); then
    echo -e "${RED}${BOLD}Build failed due to forbidden string violations.${RESET}\n"
    exit 1
  fi

  if ((WARNING_COUNT > 0)); then
    echo -e "${YELLOW}${BOLD}Build completed with warnings.${RESET}\n"
    # Don't fail on warnings in shell version
    exit 0
  fi
}

main "$@"
