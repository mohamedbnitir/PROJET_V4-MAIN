# Plateforme GED IA — Suite Web & Mobile (React Native / Expo / TypeScript)

Plateforme complète de **Gestion Électronique des Documents (GED)** avec workflow de validation, authentification sécurisée (JWT + MFA TOTP + RBAC), journal d'audit, notifications, messagerie interne et outils d'intelligence artificielle.

> **Statut de publication :** projet **non publié** sur Google Play / App Store. Préparé à des fins de **démonstration technique et de candidature** (poste développeur mobile React Native).

---

## Distinction transparente : travail initial vs améliorations ajoutées

### 1. Travail initial (commit baseline `chore(baseline)`)

- **`backend/`** : API modulaire Node.js / Express / TypeScript (auth JWT + MFA TOTP + refresh rotation, RBAC, documents, chiffrement AES-256-GCM, versions, workflow de validation, audit, notifications, proxy IA, scripts de seed).
- **`frontend/`** : Application web React 18 / Vite / Tailwind CSS / Zustand / Axios (connexion, MFA, dashboard, documents, fiche document, upload, workflow, outils IA, rapports, audit, administration utilisateurs, notifications, activité, paramètres).
- **`database/`** : Schéma PostgreSQL complet (`schema.sql`), migrations `001` à `007` et seeds initiaux.
- **`ai-service/`** : Microservice Python/FastAPI dédié (OCR, classification, résumé, NER, recherche sémantique, anomalies).
- **`infrastructure/`**, **`security/`**, **`scripts/`**, **`docker-compose*.yml`** : Docker Compose, configuration Nginx/Kubernetes, politiques sécurité, scripts de santé.
- **Documentation et livrables initiaux** : `STATUT_PROJET_ET_RESTANT.md`, `RECETTE_FINALE.md`, `AUDIT-SYSTEM-INTEGRITY.md`, présentations et rapports PFE.

### 2. Améliorations ajoutées (commits suivants dans l'historique Git)

- **Sécurité & corrections backend :**
  - Suppression des appels de télémétrie debug résiduels vers `http://127.0.0.1:7538/ingest/...` dans `rateLimiter.ts` et `user.controller.ts`.
  - Correction du bug **404 systématique** sur `documentService.restore()` (`includeDeleted: true` manquant).
  - Réutilisation des validateurs `validateDocumentUploadInput` / `validateDocumentUpdateInput` dans `document.controller.ts` (suppression du `JSON.parse()` non protégé sur `tags`).
  - Correction de `sanitize.ts` qui corrompait les apostrophes françaises (`'`), les slashs (`/`) et les jetons (JWT/MFA/reset).
  - Validation stricte du format hexadécimal 64 caractères pour `ENCRYPTION_KEY` dans `env.ts`.
  - Validation typée des préférences booléennes dans `PATCH /api/v1/notifications/preferences`.
  - Assainissement de `.env.example` (remplacement des clés/mots de passe par défaut par des placeholders explicites).
- **Évolutions backend compatibles mobile :**
  - Harmonisation en `camelCase` de `GET /api/v1/auth/me` (corrigeait `firstName`, `lastName`, `mfaEnabled` à `undefined`).
  - Ajout de **`PATCH /api/v1/auth/me`** (mise à jour du profil utilisateur).
  - Support sécurisé des clients mobiles via le header **`X-Client-Type: mobile`** (retourne les tokens JWT pour `expo-secure-store`, tout en conservant les cookies `HttpOnly` inchangés pour le web).
  - Révocation du refresh token lors du `logout`.
  - Nouveau module de **messagerie interne liée aux documents** : `backend/src/modules/messages/` + migration `database/migrations/008_create_messages.sql` + mise à jour de `database/schema.sql`.
  - Nouveaux tests unitaires backend : `backend/tests/messages_profile.test.ts`.
- **Corrections frontend web :**
  - Correction du bug `[object Object]` dans `authService.ts` (lecture de `response.data.error.message`).
  - Nettoyage des commentaires multilingues et ajout de `updateProfile()` dans `authService.ts` / `authStore.ts`.
  - Alignement de `validatePassword()` avec la politique backend.
  - Ajout de `frontend/.eslintrc.cjs`.
- **Nouvelle application mobile (`mobile/`) — React Native / Expo / TypeScript :**
  - Architecture modulaire stricte : `theme`, `types`, `data`, `utils`, `services`, `store`, `components`, `navigation`, `screens`.
  - Stockage chiffré des jetons via **`expo-secure-store`** (jamais `AsyncStorage`).
  - Intercepteur Axios avec **file d'attente refresh single-flight** sur les erreurs `401`.
  - **Mode démonstration autonome** avec données entièrement fictives (`mobile/src/data/demoData.ts`) pour tester tous les écrans sans Docker/PostgreSQL.
  - Écrans complets :
    - Authentification (`LoginScreen`, `MfaScreen`)
    - Tableau de bord (`DashboardScreen`) avec KPIs et accès rapides
    - Documents (`DocumentsScreen`) : **recherche texte**, **filtres statut / catégorie**, tri, pull-to-refresh
    - Fiche document (`DocumentDetailScreen`) : métadonnées, synthèse IA, actions workflow (soumettre / approuver / rejeter avec motif), création de discussion liée
    - Messagerie interne (`ConversationsScreen`, `ChatScreen`) : recherche, badges non-lus, création de fil, lien document, envoi de messages
    - Notifications (`NotificationsScreen`) : filtre toutes / non lues, marquer lu / tout lire, préférences d'alerte
    - Profil (`ProfileScreen`) : édition prénom/nom, rôle, statut MFA, mode démo/API, déconnexion
  - Tests Jest unitaires & d'intégration : `mobile/__tests__/documentFilters.test.ts`, `validators.test.ts`, `stores.integration.test.ts`.
  - Configuration Android installable prête : `mobile/app.json`, `mobile/eas.json` (profil `preview` en APK interne, `production` en AAB).

---

## Architecture globale

```mermaid
flowchart LR
  Mobile["mobile/ (React Native + Expo + TS)"] -->|HTTPS / Bearer + X-Client-Type: mobile| API["backend/ (Express + TS)"]
  Web["frontend/ (React + Vite + TS)"] -->|HttpOnly Cookies| API
  API --> PG[("PostgreSQL (migrations 001..008)")]
  API --> Redis[("Redis (sessions / blacklist / MFA)")]
  API --> MinIO[("MinIO / S3 (AES-256-GCM)")]
  API --> AI["ai-service/ (FastAPI Python)"]
  Mobile -.->|"Mode Demo (sans serveur)"| Demo["src/data/demoData.ts"]
```

---

## Stack technique

| Couche | Technologies |
| --- | --- |
| **Mobile** | React Native 0.76, Expo SDK 52, TypeScript 5.7 (strict), React Navigation 7 (Bottom Tabs + Native Stack), Zustand 4, Axios, `expo-secure-store`, Jest / `ts-jest` |
| **Frontend Web** | React 18, TypeScript, Vite, Tailwind CSS, React Router, Zustand, Axios |
| **Backend API** | Node.js, Express 4, TypeScript, PostgreSQL (`pg`), Redis, MinIO / S3, JWT HS256, `speakeasy` (TOTP), AES-256-GCM |
| **Service IA** | Python / FastAPI (OCR, classification, résumé, extraction NER, recherche sémantique) |
| **Infra** | Docker / Docker Compose, Nginx, Kubernetes manifests, EAS Build (Android APK/AAB) |

---

## Installation et lancement

### Prérequis

- Node.js 20+ et `npm`
- (Optionnel pour le mode API réelle) Docker & Docker Compose
- (Optionnel pour le build Android) Expo Go sur smartphone, compte Expo (`eas-cli`) ou Android Studio / JDK 17

### 1. Configuration des variables d'environnement

```bash
# Racine (Docker / Backend)
cp .env.example .env

# Mobile (Expo)
cp mobile/.env.example mobile/.env
```

> **Sécurité :** ne committez jamais les fichiers `.env`. Remplacez tous les placeholders `CHANGE_ME_*` dans `.env` avant de démarrer l'API réelle. Ne placez jamais de secret serveur dans une variable `EXPO_PUBLIC_*`.

### 2. Lancer l'application mobile (mode démo ou API)

```bash
cd mobile
npm install
npm start
```

- Avec `EXPO_PUBLIC_ENABLE_DEMO_MODE=true`, cliquez sur **« Découvrir avec les données de démo »** pour explorer immédiatement tous les écrans avec des données fictives.
- Pour connecter l'app au backend local :
  - Émulateur Android : `EXPO_PUBLIC_API_URL=http://10.0.2.2:5000/api/v1`
  - Simulateur iOS : `EXPO_PUBLIC_API_URL=http://localhost:5000/api/v1`
  - Téléphone physique : `EXPO_PUBLIC_API_URL=http://<IP_LOCALE_PC>:5000/api/v1`

### 3. Lancer le backend et le web

```bash
# Backend
cd backend && npm install && npm run dev

# Frontend Web
cd frontend && npm install && npm run dev
```

Appliquez également la nouvelle migration SQL si vous utilisez une base PostgreSQL existante :

```bash
psql -U <user> -d <db> -f database/migrations/008_create_messages.sql
```

### 4. Tests, linting, typecheck et build

```bash
# Mobile
cd mobile
npm run typecheck
npm run lint
npm test

# Backend
cd ../backend
npm test
npm run build

# Frontend Web
cd ../frontend
npm test
npm run build
```

### 5. Générer un APK Android installable

La configuration EAS est déjà prête dans `mobile/eas.json` :

```bash
cd mobile
npx eas-cli login
npm run build:android:preview   # Génère un APK interne installable
```

---

## Captures d'écran

Aucune capture n'est fabriquée. Une fois `npm start` lancé sur émulateur ou Expo Go, ajoutez vos captures réelles dans `docs/screenshots/` :

- `docs/screenshots/mobile-login.png` — Écran de connexion & bouton Mode démo
- `docs/screenshots/mobile-dashboard.png` — Tableau de bord et KPIs
- `docs/screenshots/mobile-documents.png` — Recherche & filtres documentaires
- `docs/screenshots/mobile-document-detail.png` — Fiche document, résumé IA & workflow
- `docs/screenshots/mobile-messages.png` — Messagerie interne & fil lié au document
- `docs/screenshots/mobile-notifications.png` — Notifications & préférences
- `docs/screenshots/mobile-profile.png` — Gestion du profil & sécurité

---

## Vérifications réellement exécutées & limites connues

### Ce qui a été vérifié dans cet environnement

Contrôles relancés le 27 décembre 2026, avec Node v26.15.1 disponible dans `C:\Program Files\nodejs` :

| Périmètre | Tests | Lint | TypeScript | Compilation |
| --- | --- | --- | --- | --- |
| Mobile | 20 tests Jest réussis, 4 suites | Réussi | Réussi | Export Android Expo réussi |
| Backend | 11 tests réussis | Réussi | Réussi | `npm run build` réussi |
| Web | 7 tests réussis | Réussi | Réussi | Build Vite réussi |

L'export mobile dans `mobile/dist` contient un bundle Hermes et ses ressources : **ce n'est pas un APK installable**. Aucun APK ni AAB n'a été produit. Java n'est pas disponible dans le PATH vérifié. Le build web signale une base Browserslist ancienne.

Les tests couvrent les validateurs, des calculs métier et les stores mobiles avec données fictives. Les six nouveaux tests de session vérifient notamment la purge après déconnexion, les réponses tardives, les écritures de jetons obsolètes et la conservation des jetons hors ligne. Ils ne remplacent pas une recette sur appareil relié à PostgreSQL, Redis et MinIO.

L'audit `npm audit --json` mobile signale **21 alertes : 15 modérées, 5 élevées et 1 critique**, notamment dans l'arbre d'outillage Expo. Une migration majeure coordonnée est nécessaire pour plusieurs correctifs proposés. Aucun `npm audit fix --force` n'a été exécuté. Ne pas considérer cette version comme prête pour la production.

### Limites connues

1. **Application mobile non publiée** : pas de build signé APK/AAB généré dans cet environnement (voir section EAS ci-dessus).
2. **Dépendances et validation sur appareil** : les dépendances vulnérables restent à traiter et les parcours réels API/MFA/documents/messagerie restent à tester de bout en bout. Le lint TypeScript est maintenant installé et opérationnel dans les trois applications.
3. **Upload mobile & prévisualisation PDF native** : non intégrés dans cette v1 mobile (le backend `/documents` est prêt pour `multipart/form-data`).
4. **Messagerie temps réel** : basée sur REST (pas encore de WebSocket / Socket.IO).
5. **Notifications push natives** : gérées in-app via REST (intégration Expo Push Notifications possible en v2).
6. **Messagerie mobile en mode API** : la sélection des destinataires utilise encore des données de démonstration ; son raccordement à des contacts autorisés du backend reste à terminer. Les autorisations par document des discussions et workflows doivent être couvertes par des tests d'intégration.

### Corrections de consolidation avec Codex

Cette reprise conserve le projet existant. Elle ajoute l'isolation des stores entre sessions, le rejet des réponses obsolètes, la validation des jetons de connexion/MFA, un stockage SecureStore sans repli silencieux en mémoire et la désactivation du mode démo dans le profil EAS production. Elle corrige aussi l'affichage des erreurs structurées lors des imports web et configure le lint TypeScript backend/web/mobile.

Le commit `chore(baseline)` est une photographie du travail reçu, pas une preuve d'auteur de chaque ligne. Les contributions antérieures peuvent déjà inclure une assistance IA. Les modifications suivantes sont des améliorations réalisées avec Codex, à distinguer du travail initial dans une candidature.

---

## Historique Git

Exécutez `git log --oneline` pour consulter la séparation nette entre :

1. `chore(baseline)` : code initial importé sans modification.
2. `fix(backend)` : suppressions debug, durcissement sécurité, corrections `restore` / `sanitize` / validation.
3. `feat(backend)` : `PATCH /auth/me`, `camelCase`, Bearer mobile, messagerie interne, migration SQL, tests.
4. `fix(frontend)` : parsing d'erreur `ApiResponse`, validation mot de passe, `updateProfile`, `.eslintrc.cjs`.
5. `feat(mobile)` : application React Native / Expo / TypeScript complète.
6. `test(mobile)` : tests unitaires et d'intégration Jest.
7. `docs` : ce README professionnel.
