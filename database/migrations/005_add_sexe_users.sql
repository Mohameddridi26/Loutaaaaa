ALTER TABLE users
  ADD COLUMN IF NOT EXISTS sexe ENUM('homme', 'femme') NULL AFTER prenom;
