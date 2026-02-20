const pool = require('./config/database');

async function runMigrations() {
  try {
    const [cols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'statut_membre'`
    );
    if (cols.length === 0) {
      await pool.execute(`
        ALTER TABLE users
          ADD COLUMN statut_membre VARCHAR(20) DEFAULT NULL,
          ADD COLUMN numero_membre VARCHAR(20) DEFAULT NULL
      `);
      try {
        await pool.execute("CREATE UNIQUE INDEX idx_numero_membre ON users(numero_membre)");
      } catch (e) {
        if (!e.message || !e.message.includes('Duplicate')) console.error('Migration index:', e.message);
      }
      await pool.execute("UPDATE users SET statut_membre = 'ACTIF' WHERE role = 'membre' AND (statut_membre IS NULL OR statut_membre = '')");
      console.log('Migration 001: statut_membre et numero_membre ajoutés à users');
    }
  } catch (e) {
    console.error('Migration:', e.message);
  }

  // Seed tarifs par défaut si la table est vide (données depuis la base)
  try {
    const [rows] = await pool.execute('SELECT COUNT(*) as n FROM tarifs');
    if (rows[0].n === 0) {
      await pool.execute(`
        INSERT INTO tarifs (id, name, price, period, description, popular, actif) VALUES
        ('mensuel', 'Mensuel', 160.00, '/mois', 'Accès flexible sans engagement', 0, 1),
        ('trimestriel', 'Trimestriel', 420.00, '/3 mois', 'L''équilibre parfait', 1, 1),
        ('annuel', 'Annuel', 1460.00, '/an', 'Le meilleur rapport qualité/prix', 0, 1)
      `);
      const features = [
        ['mensuel', 'Accès illimité à la salle'],
        ['mensuel', 'Cours collectifs inclus'],
        ['mensuel', 'Vestiaires & Douches'],
        ['mensuel', 'Application mobile'],
        ['trimestriel', 'Tout du forfait Mensuel'],
        ['trimestriel', '1 séance coaching offerte'],
        ['trimestriel', 'Programme IA personnalisé'],
        ['trimestriel', 'Accès heures creuses étendu'],
        ['trimestriel', 'Gel d\'abonnement (7 jours)'],
        ['annuel', 'Tout du forfait Trimestriel'],
        ['annuel', '4 séances coaching offertes'],
        ['annuel', 'Accès 24h/24'],
        ['annuel', 'Gel d\'abonnement (30 jours)'],
        ['annuel', 'Invité gratuit 1x/mois'],
        ['annuel', 'Réduction partenaires'],
      ];
      for (const [tarifId, feature] of features) {
        await pool.execute('INSERT INTO tarif_features (tarif_id, feature) VALUES (?, ?)', [tarifId, feature]);
      }
      console.log('Seed: tarifs par défaut (Mensuel, Trimestriel, Annuel) insérés.');
    }
  } catch (e) {
    console.error('Seed tarifs:', e.message);
  }

  // Suppression de la table membre_cartes (non utilisée ; paiement via carte_bancaire_test)
  try {
    await pool.execute('DROP TABLE IF EXISTS membre_cartes');
    console.log('Migration: table membre_cartes supprimée.');
  } catch (e) {
    console.error('Migration drop membre_cartes:', e.message);
  }

  // Paiements : ajouter user_id et rendre inscription_id nullable
  try {
    const [cols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'paiements' AND COLUMN_NAME = 'user_id'`
    );
    if (cols.length === 0) {
      await pool.execute('ALTER TABLE paiements ADD COLUMN user_id VARCHAR(50) NULL AFTER id');
      await pool.execute('ALTER TABLE paiements MODIFY COLUMN inscription_id VARCHAR(50) NULL');
    }
  } catch (e) {
    console.error('Migration paiements:', e.message);
  }

  // Table CarteBancaireTest : cartes de test pré-remplies (simulation académique)
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS carte_bancaire_test (
        id VARCHAR(50) PRIMARY KEY,
        numero_carte VARCHAR(16) NOT NULL UNIQUE,
        titulaire VARCHAR(255) NOT NULL,
        date_expiration VARCHAR(5) NOT NULL COMMENT 'MM/AA',
        cvv VARCHAR(4) NOT NULL,
        solde_disponible DECIMAL(10, 2) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_numero (numero_carte)
      )
    `);
    const [count] = await pool.execute('SELECT COUNT(*) as n FROM carte_bancaire_test');
    if (count[0].n === 0) {
      await pool.execute(`
        INSERT INTO carte_bancaire_test (id, numero_carte, titulaire, date_expiration, cvv, solde_disponible) VALUES
        ('cbt-1', '1111222233334444', 'Titulaire Test 1', '12/28', '123', 500.00),
        ('cbt-2', '5555666677778888', 'Titulaire Test 2', '06/27', '456', 50.00),
        ('cbt-3', '9999000011112222', 'Titulaire Test 3', '01/30', '789', 1000.00)
      `);
      console.log('Seed: cartes bancaires de test insérées (1111...4444, 5555...8888, 9999...2222).');
    }
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration carte_bancaire_test:', e.message);
  }

  // Table reports (signalements membre/coach vers admin)
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS reports (
        id VARCHAR(50) PRIMARY KEY,
        auteur_id VARCHAR(50) NOT NULL,
        auteur_role VARCHAR(20) NOT NULL DEFAULT 'membre',
        type VARCHAR(50) NOT NULL,
        titre VARCHAR(255) NOT NULL,
        description TEXT,
        date_creation DATE NOT NULL,
        statut VARCHAR(20) NOT NULL DEFAULT 'en_attente',
        reponse_admin TEXT NULL,
        date_reponse DATE NULL,
        INDEX idx_auteur (auteur_id),
        INDEX idx_statut (statut)
      )
    `);
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration reports:', e.message);
  }
}

module.exports = { runMigrations };
