-- Ajouter champs de date de naissance et photo de profil à la table users
ALTER TABLE users ADD COLUMN date_of_birth DATE;
ALTER TABLE users ADD COLUMN profile_photo_path VARCHAR(500);
ALTER TABLE users ADD COLUMN statut_membre VARCHAR(50) DEFAULT 'EN_ATTENTE';
ALTER TABLE users ADD COLUMN numero_membre VARCHAR(50);

-- Ajouter un index pour les requêtes de filtrage
CREATE INDEX idx_date_of_birth ON users(date_of_birth);
