-- Gel (suspension temporaire) des abonnements Trimestriel et Annuel
-- gel_debut / gel_fin : période pendant laquelle l'abonnement est suspendu
-- La date_fin est prolongée d'autant à la mise en gel

USE fitzone_db;

ALTER TABLE abonnements
  ADD COLUMN gel_debut DATE NULL AFTER statut,
  ADD COLUMN gel_fin DATE NULL AFTER gel_debut;
