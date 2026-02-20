-- Statut du membre : EN_ATTENTE (après inscription), ACTIF (accepté), REFUSE
-- numero_membre : identifiant unique ex. FIT-2026-0001 (généré à l'acceptation)
ALTER TABLE users
  ADD COLUMN statut_membre VARCHAR(20) DEFAULT NULL,
  ADD COLUMN numero_membre VARCHAR(20) DEFAULT NULL UNIQUE;

UPDATE users SET statut_membre = 'ACTIF' WHERE role = 'membre' AND statut_membre IS NULL;
