# VAZACAR

**Le marketplace technique multivendeur**

> Connaissez ce que vous vendez. Achetez en toute transparence.

---

## À propos

VAZACAR est une plateforme de marketplace multivendeur spécialisée dans la vente de véhicules et de pièces détachées, avec un système unique d'**éclaté technique** en 360° permettant une transparence totale sur l'état des véhicules.

### Caractéristiques principales

- 🔍 **Recherche avancée** : Classique, accidentologie, pièces détachées
- 🎨 **Éclaté technique 360°** : 4 couches (carrosserie, habitacle, mécanique, châssis)
- 🌍 **Multilingue** : FR, EN, DE (+ autres langues)
- 🤝 **Module Gentleman** : Contact, RDV, gestion des litiges
- 📧 **Notifications** : Email et centre de notifications in-app
- 💎 **Abonnements** : Gratuit, Premium (19€/mois), Shield (299€/mois)
- 🚀 **Boost IA** : Amélioration automatique des annonces

---

## Build & CI

### Vérification des chaînes interdites

Le projet utilise un système automatisé de vérification des chaînes interdites qui s'exécute à chaque build et dans la CI/CD.

#### Qu'est-ce qui est vérifié ?

Le système scanne automatiquement :

- ✅ **Code source** (JS, TS, Python, Go, Java, PHP, etc.)
- ✅ **Fichiers i18n** (JSON, YAML, traductions)
- ✅ **Templates email** (HTML, MJML, Handlebars, EJS)
- ✅ **Métadonnées SEO** (balises meta, OpenGraph, Twitter Cards)
- ✅ **Sitemap** (XML, TXT)
- ✅ **robots.txt**
- ✅ **Configuration** (YAML, JSON, ENV)

#### Catégories de violations

1. **Marques concurrentes** : mobile.de, autoscout24, leboncoin, etc.
2. **Contenu placeholder** : TODO, FIXME, lorem ipsum, test@test.com
3. **Credentials hardcodés** : Mots de passe, clés API en dur
4. **Domaines email incorrects** : @gmail.com au lieu de @vazacar.com
5. **Debug console** : console.log, debugger (warnings)
6. **Langage inapproprié** : Profanité et termes offensants
7. **Violations SEO** : Meta tags vides, descriptions manquantes

### Utilisation

#### Installation

```bash
npm install
```

#### Vérification locale

```bash
# Version Node.js (recommandée)
npm run verify:strings

# Version stricte (warnings = erreurs)
npm run verify:strings:strict

# Version Shell (sans dépendances)
.ci/verify-strings.sh
```

#### Options CLI

```bash
# Node.js version
node .ci/verify-strings.js [options]

Options:
  --severity=error|warning    Niveau minimum de sévérité (défaut: warning)
  --fix                       Tentative de correction automatique (futur)

Exemples:
  node .ci/verify-strings.js --severity=error
  node .ci/verify-strings.js --severity=warning
```

#### Configuration

La configuration se trouve dans `.ci/forbidden-strings.json`.

Structure :

```json
{
  "rules": {
    "nom_de_la_regle": {
      "description": "Description de la règle",
      "severity": "error|warning",
      "strings": ["chaîne1", "chaîne2"],
      "patterns": ["regex1", "regex2"],
      "exceptions": {
        "files": ["**/*.test.*"],
        "contexts": ["// Exception:"]
      }
    }
  },
  "file_types": {
    "code": {
      "extensions": [".js", ".ts"],
      "check_rules": ["rule1", "rule2"]
    }
  }
}
```

#### Ajouter une exception

Pour autoriser une chaîne normalement interdite dans un contexte spécifique :

```javascript
// Exception: mobile.de est mentionné pour la taxonomie
const taxonomy = 'alignée sur la taxonomie mobile.de';
```

Ou dans le fichier de configuration :

```json
{
  "rules": {
    "competitor_brands": {
      "exceptions": {
        "contexts": ["// Exception:", "taxonomie mobile.de"]
      }
    }
  }
}
```

### CI/CD

#### GitHub Actions

Le workflow `.github/workflows/ci.yml` s'exécute automatiquement sur :

- ✅ Push vers `main`, `develop`, `release/**`, `hotfix/**`, `claude/**`
- ✅ Pull requests vers `main` et `develop`
- ✅ Déclenchement manuel

**Le build échouera** si des violations de niveau `error` sont détectées.

#### Intégration locale (Git Hooks)

Pour vérifier automatiquement avant chaque commit :

```bash
# Ajouter à .git/hooks/pre-commit
#!/bin/sh
npm run verify:strings
```

Ou utiliser [husky](https://typicode.github.io/husky/) :

```bash
npm install --save-dev husky
npx husky init
echo "npm run verify:strings" > .husky/pre-commit
```

---

## Structure du projet

```
vazacar/
├── .ci/
│   ├── forbidden-strings.json    # Configuration des règles
│   ├── verify-strings.js         # Script de vérification Node.js
│   └── verify-strings.sh         # Script de vérification Shell
├── .github/
│   └── workflows/
│       └── ci.yml                # Workflow GitHub Actions
├── src/                          # Code source (à créer)
├── i18n/                         # Traductions (à créer)
├── emails/                       # Templates email (à créer)
├── public/                       # Assets publics (à créer)
├── package.json                  # Configuration npm
└── README.md                     # Ce fichier
```

---

## Configuration Email

### Domaines autorisés

- ✅ `admin@vazacar.com`
- ✅ `root@vazacar.com`
- ✅ `info@vazacar.com`
- ✅ `no-reply@vazacar.com`
- ✅ `dmarc@vazacar.com`

### SMTP (Production)

```
Host: smtp.vazacar.com
Port: 465 (TLS implicite) ou 587 (STARTTLS)
Auth: LOGIN/PLAIN
```

### IMAP (Réception)

```
Host: imap.vazacar.com
Port: 993 (SSL/TLS)
```

### DNS Records

- **SPF** : Include du relai
- **DKIM** : Clé 2048 bits
- **DMARC** : `p=quarantine; pct=100; rua=mailto:dmarc@vazacar.com`

---

## Comptes de développement

Les comptes seed pour le développement :

```
root@vazacar.com    (superadmin)
admin@vazacar.com   (admin)
user@vazacar.com    (utilisateur standard)
```

---

## Contribution

### Standards de code

- ✅ Aucune chaîne interdite (vérifié automatiquement)
- ✅ Pas de console.log en production
- ✅ Email uniquement @vazacar.com (hors tests)
- ✅ Pas de credentials hardcodés
- ✅ Utiliser les constantes d'environnement

### Workflow de développement

1. Créer une branche feature : `git checkout -b feature/ma-fonctionnalite`
2. Développer et tester localement
3. Vérifier les chaînes interdites : `npm run verify:strings`
4. Commit : `git commit -m "feat: description"`
5. Push : `git push origin feature/ma-fonctionnalite`
6. Créer une Pull Request

---

## Environnements

- **Production** : `https://vazacar.com`
- **Staging** : `https://staging.vazacar.com`
- **Development** : `http://localhost:3000`

---

## Variables d'environnement

Créer un fichier `.env` :

```bash
# Application
NODE_ENV=development
DOMAIN=vazacar.com
BRAND=VAZACAR

# Base de données
DATABASE_URL=postgresql://...

# Email
SMTP_HOST=smtp.vazacar.com
SMTP_PORT=465
SMTP_USER=no-reply@vazacar.com
SMTP_PASS=***
ALLOW_EXTERNAL_SENDER=false

# IA
OPENAI_API_KEY=***
AI_BOOST_ENABLED=true

# Sécurité
JWT_SECRET=***
ENCRYPTION_KEY=***
```

---

## Licence

Propriétaire - © 2024 VAZACAR. Tous droits réservés.

---

## Support

- 📧 Email : support@vazacar.com
- 📞 Téléphone : À définir
- 🌐 Site web : https://vazacar.com

---

**Construit avec ❤️ pour la transparence dans l'automobile**
