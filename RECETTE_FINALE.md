# Recette finale - GED IA

**Date de reference :** 3 avril 2026  
**Objectif :** verifier les flux critiques avant cloture technique ou livraison

---

## 1. Preparation

### Environnement attendu

- frontend demarrable
- backend demarrable
- base PostgreSQL accessible
- Redis accessible
- stockage objet accessible
- service IA accessible si la recette couvre OCR, resume, classification ou recherche semantique

### Verifications initiales

- `frontend`: `npm test`
- `frontend`: `npm run build`
- `backend`: `npm test`
- `backend`: `npm run build`

### Comptes utiles

Prevoir au minimum :

- un compte `ADMIN`
- un compte metier standard
- un compte pouvant consulter sans tout administrer

---

## 2. Recette auth et securite

### Connexion

- ouvrir `/login`
- verifier qu'un compte valide peut se connecter
- verifier qu'un compte invalide recoit un message d'erreur propre
- verifier que la redirection post-login amene vers l'application protegee

### MFA

- ouvrir `/settings?tab=security` avec un compte connecte
- activer la MFA depuis les parametres
- verifier l'affichage du secret / QR code
- verifier qu'un code TOTP valide active bien la MFA
- verifier qu'un code TOTP invalide est refuse
- se deconnecter
- verifier le parcours `/login -> /mfa`
- verifier qu'un code TOTP valide permet de terminer la connexion

### Mot de passe oublie et reset

- ouvrir `/forgot-password`
- envoyer une demande de reinitialisation
- verifier le message de confirmation
- ouvrir `/reset-password`
- verifier les regles de mot de passe
- verifier qu'un nouveau mot de passe valide permet ensuite de se reconnecter

---

## 3. Recette documentaire

### Liste documents

- ouvrir `/documents`
- verifier la recherche texte
- verifier les filtres categorie, statut, confidentialite
- verifier les vues qualite
- verifier les vues IA
- verifier les vues croisees `IA + qualite`

### Upload

- ouvrir `/upload`
- verifier le pre-remplissage si l'on vient d'un lien contextuel
- televerser un document valide
- verifier la redirection vers la fiche document
- verifier que les metadonnees saisies sont bien visibles

### Fiche document

- ouvrir `/documents/:id`
- verifier l'affichage des details
- verifier la modification des metadonnees
- verifier les tags, la description, la categorie et la confidentialite
- verifier les liens de retour vers documents, dashboard, rapports ou workflow si presents

---

## 4. Recette workflow

### Board workflow

- ouvrir `/workflow`
- verifier les vues filtrees
- verifier la recherche
- verifier les badges `Validation IA a revoir` et `Validation IA prete`
- verifier qu'un clic permet bien d'ouvrir la fiche document

### Traitement

- soumettre un document au workflow
- verifier le passage en `EN_ATTENTE`
- verifier les cartes de synthese du board
- verifier qu'une action de validation ou rejet met a jour l'etat attendu

---

## 5. Recette IA

### Outils IA

- ouvrir `/ai`
- verifier les onglets principaux
- verifier OCR
- verifier analyse IA
- verifier recherche semantique

### Flux document -> IA -> document

- depuis une fiche document, lancer `Analyser avec IA`
- verifier que le document source apparait dans la page IA
- verifier l'enregistrement du rapport IA
- revenir sur la fiche document
- verifier `Dernier rapport IA`, `Rapport IA persiste` ou `Insights IA persistés`
- verifier `Pre-remplir les metadonnees`
- verifier `Appliquer et enregistrer`
- verifier la reouverture dans IA

### Nettoyage IA

- verifier `Retirer`
- verifier `Reinitialiser les insights IA`
- verifier la confirmation avant reinitialisation complete
- verifier l'impact dans le bloc `Activite IA`

---

## 6. Recette dashboard et rapports

### Dashboard

- ouvrir `/`
- verifier les blocs documents, qualite, IA, workflow, comptes et notifications
- verifier les raccourcis vers documents, workflow, audit, rapports et IA

### Rapports

- ouvrir `/reports`
- verifier les syntheses documentaires
- verifier les blocs IA, qualite, workflow et comptes
- verifier que les cartes actionnables ouvrent les bonnes vues filtrees

---

## 7. Recette administration et supervision

### Utilisateurs

- ouvrir `/users`
- verifier les vues rapides
- verifier les filtres role / statut / recherche
- verifier export CSV, export JSON, copie du lien et copie des emails

### Audit

- ouvrir `/audit`
- verifier les filtres synchronises dans l'URL
- verifier `success=true/false`
- verifier les liens profonds depuis dashboard ou rapports

### Notifications

- ouvrir `/notifications`
- verifier les filtres et la recherche
- verifier la vue `non lues`
- verifier la coherence avec settings et dashboard

### Activite

- ouvrir `/activity`
- verifier la vue agregant audit et notifications
- verifier les raccourcis vers les pages source

---

## 8. Criteres de validation finale

La recette peut etre consideree comme reussie si :

- les tests automatises passent
- les builds frontend et backend passent
- les flux critiques ci-dessus sont valides sans blocage
- les redirections profondes restent coherentes
- les erreurs utilisateur sont comprensibles
- aucun module critique ne presente de regression visible

---

## 9. Points restant hors recette

Cette recette ne remplace pas :

- une campagne de performance
- un audit securite complet
- une verification d'exploitation en production
- une optimisation avancee du bundle frontend

---

## 10. Suivi

Pour chaque execution de recette, noter :

- date
- environnement
- executant
- modules testes
- anomalies observees
- decision finale : `OK`, `OK avec reserves`, `KO`
