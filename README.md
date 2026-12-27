# Plateforme GED IA - Ministere de l'Education Nationale

## Vue d'ensemble

La plateforme GED IA est une application de gestion electronique des documents orientee administration publique. Elle combine gestion documentaire, workflow de validation, audit, notifications, administration des utilisateurs et outils d'intelligence artificielle.

Le projet est structure en deux applications principales :

- `frontend/` : interface React + TypeScript + Vite
- `backend/` : API Node.js + TypeScript + Express

Des services d'infrastructure et d'IA completent l'ensemble dans les environnements Docker.

## Fonctionnalites principales

### Authentification et securite

- Connexion par email et mot de passe
- MFA TOTP
- Refresh tokens et gestion de session
- Verrouillage apres echecs de connexion
- RBAC et permissions par module
- Journalisation d'audit
- Chiffrement de contenus sensibles

### Gestion documentaire

- Upload et stockage de documents
- Metadonnees documentaires
- Categories, confidentialite, statuts et versions
- Consultation, recherche, filtres et vues qualite
- Corbeille, partages et navigation contextuelle

### Workflow

- Soumission a validation
- Suivi des etapes de traitement
- Lecture operationnelle des validations
- Vues `a revoir` et `pret` dans les parcours documentaires

### Intelligence artificielle

- OCR
- Classification
- Resume
- Extraction d'entites
- Recherche semantique
- Reinjection des suggestions IA dans la fiche document
- Suivi IA dans les documents, le dashboard, les rapports et l'audit

### Pilotage et administration

- Tableau de bord
- Rapports analytiques
- Journal d'audit
- Notifications
- Gestion des utilisateurs
- Parametres et securite du compte

## Roles reels de l'application

Les roles actuellement utilises dans le code sont :

- `ADMIN`
- `CADRE`
- `INSPECTEUR`
- `RH`
- `COMPTABLE`
- `CONSULTANT`

Ils sont definis et alignes dans :

- `backend/src/shared/enums.ts`
- `backend/src/modules/permissions/roles.config.ts`
- `frontend/src/types/auth.types.ts`

## Parcours frontend principaux

Les routes frontend actuellement exposees comprennent notamment :

- `/login`
- `/mfa`
- `/forgot-password`
- `/reset-password`
- `/`
- `/documents`
- `/documents/:id`
- `/upload`
- `/workflow`
- `/ai`
- `/reports`
- `/audit`
- `/users`
- `/notifications`
- `/activity`
- `/settings`

## Stack technique

### Frontend

- React 18
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Zustand
- Axios

### Backend

- Node.js
- TypeScript
- Express
- PostgreSQL
- Redis
- MinIO / S3-compatible

### Services complementaires

- Docker / Docker Compose
- Service IA dedie

## Lancement rapide

### Prerequis

- Node.js
- npm
- Docker et Docker Compose pour l'environnement complet

### Developpement local

Depuis `frontend/` :

```bash
npm install
npm run dev
```

Depuis `backend/` :

```bash
npm install
npm run dev
```

### Build

Frontend :

```bash
npm run build
```

Backend :

```bash
npm run build
```

## Etat reel du projet

Le projet est tres avance fonctionnellement. Les modules majeurs sont presents et le frontend a ete largement enrichi sur les parcours :

- documents
- fiche document
- dashboard
- rapports
- workflow
- audit
- IA
- administration
- settings / notifications

En revanche, le projet ne doit pas encore etre considere comme totalement finalise. Les points principaux restants sont :

- extension de la couverture de tests frontend et backend
- recette complete de bout en bout
- optimisation du bundle frontend
- maintien de la documentation au meme niveau que le code

## Recommandations de finalisation

Ordre de priorite conseille :

1. Etendre la base de tests frontend et backend
2. Documenter une recette fonctionnelle complete
3. Optimiser les chunks frontend les plus lourds
4. Finaliser la documentation d'exploitation et de livraison

## Documentation connexe

- `STATUT_PROJET_ET_RESTANT.md`
- `RECETTE_FINALE.md`
- `backend/.env.example`
- `docker-compose.yml`

## Note importante

Cette documentation decrit l'etat reel actuel du code. Si de nouveaux modules, roles ou flux sont ajoutes, ce fichier doit etre mis a jour en meme temps que l'implementation.
