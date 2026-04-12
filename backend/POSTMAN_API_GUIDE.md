# Guide API Postman - Backend FITZONE

## Configuration de base
- **Base URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev`
- **Port**: `3000`

## Authentification
La plupart des endpoints nÃ©cessitent un token JWT dans le header :
```
Authorization: Bearer VOTRE_TOKEN_ICI
```

Pour obtenir un token, utilisez d'abord l'endpoint `/api/auth/login`

---

## ðŸ” AUTHENTIFICATION (`/api/auth`)

### 1. Login (Connexion)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/auth/login`
- **Auth**: Aucune
- **Body** (JSON):
```json
{
  "email": "admin@fitzone.com",
  "password": "admin123"
}
```
- **RÃ©ponse**: Retourne un token JWT et les donnÃ©es utilisateur

### 2. Obtenir le profil utilisateur
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/auth/me`
- **Auth**: Bearer Token requis
- **Headers**:
```
Authorization: Bearer VOTRE_TOKEN
```

---

## ðŸ‘¥ UTILISATEURS (`/api/users`)

### 1. Obtenir tous les utilisateurs (Admin seulement)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/users`
- **Auth**: Bearer Token + RÃ´le Admin requis

### 2. Obtenir un utilisateur par ID
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/users/:id`
- **Auth**: Bearer Token requis
- **Exemple**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/users/admin-1`

### 3. Mettre Ã  jour un utilisateur
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/users/:id`
- **Auth**: Bearer Token requis
- **Body** (JSON):
```json
{
  "nom": "Nouveau Nom",
  "prenom": "Nouveau PrÃ©nom",
  "telephone": "0612345678",
  "cin": "AB123456"
}
```

### 4. Supprimer un utilisateur (Admin seulement)
- **MÃ©thode**: `DELETE`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/users/:id`
- **Auth**: Bearer Token + RÃ´le Admin requis

---

## ðŸ’° TARIFS (`/api/tarifs`)

### 1. Obtenir tous les tarifs (Public)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/tarifs`
- **Auth**: Aucune

### 2. CrÃ©er un tarif (Admin seulement)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/tarifs`
- **Auth**: Bearer Token + RÃ´le Admin requis
- **Body** (JSON):
```json
{
  "name": "Hebdomadaire",
  "price": 50.00,
  "period": "/semaine",
  "description": "Abonnement d'une semaine",
  "popular": false,
  "features": [
    "AccÃ¨s Ã  la salle",
    "Cours collectifs"
  ]
}
```

### 3. Mettre Ã  jour un tarif (Admin seulement)
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/tarifs/:id`
- **Auth**: Bearer Token + RÃ´le Admin requis
- **Body** (JSON):
```json
{
  "name": "Mensuel",
  "price": 180.00,
  "period": "/mois",
  "description": "Nouvelle description",
  "popular": true,
  "actif": true,
  "features": [
    "AccÃ¨s illimitÃ©",
    "Cours collectifs",
    "Vestiaires"
  ]
}
```

---

## ðŸ“ INSCRIPTIONS (`/api/inscriptions`)

### 1. CrÃ©er une inscription (Public)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/inscriptions`
- **Auth**: Aucune
- **Body** (JSON):
```json
{
  "nom": "Dupont",
  "prenom": "Jean",
  "email": "jean.dupont@email.com",
  "telephone": "0612345678",
  "cin": "AB123456",
  "type_abonnement_demande": "Mensuel",
  "methode_paiement": "carte_bancaire",
  "photo_path": "/uploads/photos/photo.jpg",
  "certificat_medical_path": "/uploads/certificats/certif.pdf",
  "assurance_path": "/uploads/assurances/assurance.pdf"
}
```

### 2. Obtenir toutes les inscriptions (Admin seulement)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/inscriptions`
- **Auth**: Bearer Token + RÃ´le Admin requis

### 3. Valider une inscription (Admin seulement)
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/inscriptions/:id/validate`
- **Auth**: Bearer Token + RÃ´le Admin requis

### 4. Rejeter une inscription (Admin seulement)
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/inscriptions/:id/reject`
- **Auth**: Bearer Token + RÃ´le Admin requis

---

## ðŸŽ« ABONNEMENTS (`/api/abonnements`)

### 1. Obtenir tous les abonnements (Admin seulement)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/abonnements`
- **Auth**: Bearer Token + RÃ´le Admin requis

### 2. Obtenir l'abonnement d'un membre
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/abonnements/user/:userId`
- **Auth**: Bearer Token requis
- **Exemple**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/abonnements/user/user-123`

### 3. CrÃ©er un abonnement (Admin seulement)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/abonnements`
- **Auth**: Bearer Token + RÃ´le Admin requis
- **Body** (JSON):
```json
{
  "user_id": "user-123",
  "tarif_id": "mensuel",
  "date_debut": "2024-01-01",
  "methode_paiement": "carte_bancaire"
}
```

### 4. Renouveler un abonnement
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/abonnements/:id/renew`
- **Auth**: Bearer Token requis
- **Body** (JSON):
```json
{
  "tarif_id": "trimestriel",
  "methode_paiement": "virement"
}
```

---

## ðŸ‹ï¸ SÃ‰ANCES (`/api/seances`)

### 1. Obtenir toutes les sÃ©ances (Public)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/seances`
- **Auth**: Aucune
- **Query Parameters** (optionnels):
  - `coach_id`: Filtrer par coach
  - `date`: Filtrer par date (format: YYYY-MM-DD)
  - `salle`: Filtrer par salle
- **Exemple**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/seances?date=2024-01-15&salle=Boxe`

### 2. CrÃ©er une sÃ©ance (Admin seulement)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/seances`
- **Auth**: Bearer Token + RÃ´le Admin requis
- **Body** (JSON):
```json
{
  "coach_id": "coach-123",
  "salle": "Boxe",
  "activite": "Boxe",
  "date": "2024-01-15",
  "heure_debut": "10:00:00",
  "duree": 60,
  "capacite_max": 20
}
```

### 3. Marquer une sÃ©ance comme complÃ©tÃ©e (Admin seulement)
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/seances/:id/complete`
- **Auth**: Bearer Token + RÃ´le Admin requis

---

## ðŸ“… RÃ‰SERVATIONS (`/api/reservations`)

### 1. Obtenir toutes les rÃ©servations
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/reservations`
- **Auth**: Bearer Token requis
- **Query Parameters** (optionnels):
  - `user_id`: Filtrer par utilisateur
  - `seance_id`: Filtrer par sÃ©ance
  - `date`: Filtrer par date

### 2. CrÃ©er une rÃ©servation (Membre ou Admin)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/reservations`
- **Auth**: Bearer Token + RÃ´le Membre ou Admin requis
- **Body** (JSON):
```json
{
  "seance_id": "seance-123",
  "user_id": "user-123"
}
```

### 3. Annuler une rÃ©servation
- **MÃ©thode**: `DELETE`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/reservations/:id`
- **Auth**: Bearer Token requis

---

## ðŸ‘¨â€ðŸ« COACHES (`/api/coaches`)

### 1. Obtenir tous les coaches (Public)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/coaches`
- **Auth**: Aucune

### 2. CrÃ©er un coach (Admin seulement)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/coaches`
- **Auth**: Bearer Token + RÃ´le Admin requis
- **Body** (JSON):
```json
{
  "nom": "Martin",
  "prenom": "Pierre",
  "email": "pierre.martin@fitzone.com",
  "password": "coach123",
  "telephone": "0612345678",
  "specialites": ["Boxe", "Musculation"],
  "salles": ["Boxe", "Musculation"]
}
```

### 3. Obtenir les disponibilitÃ©s d'un coach
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/coaches/:coachId/disponibilites`
- **Auth**: Bearer Token requis
- **Exemple**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/coaches/coach-123/disponibilites`

---

## ðŸ“¢ REPORTS (`/api/reports`)

### 1. Obtenir tous les reports (Admin seulement)
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/reports`
- **Auth**: Bearer Token + RÃ´le Admin requis

### 2. CrÃ©er un report (Membre ou Coach)
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/reports`
- **Auth**: Bearer Token requis
- **Body** (JSON):
```json
{
  "type": "probleme_technique",
  "titre": "ProblÃ¨me avec la machine",
  "description": "La machine de musculation ne fonctionne pas correctement"
}
```

### 3. RÃ©pondre Ã  un report (Admin seulement)
- **MÃ©thode**: `PUT`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/reports/:id/respond`
- **Auth**: Bearer Token + RÃ´le Admin requis
- **Body** (JSON):
```json
{
  "reponse_admin": "Le problÃ¨me a Ã©tÃ© rÃ©solu",
  "statut": "resolu"
}
```

---

## ðŸ“¤ UPLOAD (`/api/upload`)

### 1. Uploader des documents d'inscription
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/upload/inscription`
- **Auth**: Aucune
- **Body**: `form-data`
  - `photo`: (file) Photo du membre
  - `certificat_medical`: (file) Certificat mÃ©dical
  - `assurance`: (file) Assurance

### 2. Uploader un seul fichier
- **MÃ©thode**: `POST`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/api/upload/single`
- **Auth**: Aucune
- **Body**: `form-data`
  - `file`: (file) Fichier Ã  uploader

---

## ðŸ  RACINE (`/`)

### Info API
- **MÃ©thode**: `GET`
- **URL**: `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev/`
- **Auth**: Aucune
- **RÃ©ponse**: Liste de tous les endpoints disponibles

---

## ðŸ“‹ Workflow de test recommandÃ©

1. **Obtenir un token**:
   - `POST /api/auth/login` avec les identifiants admin

2. **Tester les endpoints publics**:
   - `GET /api/tarifs`
   - `GET /api/seances`
   - `GET /api/coaches`

3. **Tester les endpoints protÃ©gÃ©s**:
   - Ajouter le token dans le header `Authorization: Bearer TOKEN`
   - Tester les endpoints admin, membre, coach selon votre rÃ´le

4. **CrÃ©er des donnÃ©es de test**:
   - CrÃ©er des inscriptions
   - CrÃ©er des sÃ©ances
   - CrÃ©er des rÃ©servations

---

## ðŸ”‘ Identifiants de test

- **Email**: `admin@fitzone.com`
- **Mot de passe**: `admin123`
- **RÃ´le**: `admin`

---

## âš ï¸ Notes importantes

1. **Token JWT**: Le token expire aprÃ¨s un certain temps. Si vous recevez une erreur 401, reconnectez-vous.

2. **RÃ´les**:
   - `admin`: AccÃ¨s complet
   - `membre`: AccÃ¨s limitÃ© aux fonctionnalitÃ©s membres
   - `coach`: AccÃ¨s aux fonctionnalitÃ©s coach

3. **Format des dates**: Utilisez le format `YYYY-MM-DD` pour les dates.

4. **Format des heures**: Utilisez le format `HH:MM:SS` pour les heures (ex: `10:00:00`).

5. **Variables Postman**: Vous pouvez crÃ©er une variable `base_url` avec la valeur `https://ngoc-nonemotional-nonresolvably.ngrok-free.dev` et utiliser `{{base_url}}` dans vos requÃªtes.

