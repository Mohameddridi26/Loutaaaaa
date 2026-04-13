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

  // Users : date_of_birth + profile_photo_path (photo membre persistée après refresh)
  try {
    const [dobCols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'date_of_birth'`
    );
    if (dobCols.length === 0) {
      await pool.execute('ALTER TABLE users ADD COLUMN date_of_birth DATE NULL');
      console.log('Migration 004: date_of_birth ajouté à users');
    }

    const [photoCols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'profile_photo_path'`
    );
    if (photoCols.length === 0) {
      await pool.execute('ALTER TABLE users ADD COLUMN profile_photo_path VARCHAR(500) NULL');
      console.log('Migration 004: profile_photo_path ajouté à users');
    }

    const [idxRows] = await pool.execute(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = 'idx_date_of_birth'`
    );
    if (idxRows.length === 0) {
      await pool.execute('CREATE INDEX idx_date_of_birth ON users(date_of_birth)');
      console.log('Migration 004: index idx_date_of_birth créé');
    }

    const [sexeCols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'sexe'`
    );
    if (sexeCols.length === 0) {
      await pool.execute("ALTER TABLE users ADD COLUMN sexe ENUM('homme','femme') NULL AFTER prenom");
      console.log('Migration 005: sexe ajouté à users');
    }
  } catch (e) {
    console.error('Migration users profil/date_naissance:', e.message);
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
        ['trimestriel', 'Tout le forfait Mensuel'],
        ['trimestriel', '1 séance de coaching offerte'],
        ['trimestriel', 'Programme IA personnalisé'],
        ['trimestriel', 'Accès heures creuses étendu'],
        ['trimestriel', 'Gel d\'abonnement (7 jours)'],
        ['annuel', 'Tout le forfait Trimestriel'],
        ['annuel', '4 séances de coaching offertes'],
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

  // Corriger toutes les fautes de caractères (UTF-8) et de grammaire dans tarif_features
  try {
    // Mensuel
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Accès illimité à la salle' WHERE tarif_id = 'mensuel' AND (feature LIKE 'Acc%salle%' OR feature LIKE 'AccÃ%')"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Cours collectifs inclus' WHERE tarif_id = 'mensuel' AND feature LIKE 'Cours collectifs%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Vestiaires & Douches' WHERE tarif_id = 'mensuel' AND feature LIKE 'Vestiaires%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Application mobile' WHERE tarif_id = 'mensuel' AND feature LIKE 'Application mobile%'"
    );
    // Trimestriel
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Tout le forfait Mensuel' WHERE tarif_id = 'trimestriel' AND feature LIKE '%forfait%Mensuel%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = '1 séance de coaching offerte' WHERE tarif_id = 'trimestriel' AND feature LIKE '%1%coaching%offerte%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Programme IA personnalisé' WHERE tarif_id = 'trimestriel' AND feature LIKE 'Programme IA%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Accès heures creuses étendu' WHERE tarif_id = 'trimestriel' AND feature LIKE '%heures creuses%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Gel d''abonnement (7 jours)' WHERE tarif_id = 'trimestriel' AND feature LIKE 'Gel%7%'"
    );
    // Annuel
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Tout le forfait Trimestriel' WHERE tarif_id = 'annuel' AND feature LIKE '%forfait%Trimestriel%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = '4 séances de coaching offertes' WHERE tarif_id = 'annuel' AND feature LIKE '%4%coaching%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Accès 24h/24' WHERE tarif_id = 'annuel' AND (feature LIKE '%24h%' OR feature LIKE 'AccÃ%s 24h%')"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Gel d''abonnement (30 jours)' WHERE tarif_id = 'annuel' AND feature LIKE 'Gel%30%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Invité gratuit 1x/mois' WHERE tarif_id = 'annuel' AND feature LIKE '%Invit%gratuit%'"
    );
    await pool.execute(
      "UPDATE tarif_features SET feature = 'Réduction partenaires' WHERE tarif_id = 'annuel' AND feature LIKE '%partenaires%'"
    );
    // Descriptions des tarifs (UTF-8)
    await pool.execute(
      "UPDATE tarifs SET description = 'Accès flexible sans engagement' WHERE id = 'mensuel'"
    );
    await pool.execute(
      "UPDATE tarifs SET description = 'L''équilibre parfait' WHERE id = 'trimestriel'"
    );
    await pool.execute(
      "UPDATE tarifs SET description = 'Le meilleur rapport qualité/prix' WHERE id = 'annuel'"
    );
    console.log('Migration: tarif_features et tarifs — caractères et grammaire corrigés.');
  } catch (e) {
    if (!e.message.includes('Unknown column')) console.error('Migration tarifs text:', e.message);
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

  // Abonnements : gel (suspension temporaire) Trimestriel / Annuel
  try {
    const [cols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'abonnements' AND COLUMN_NAME = 'gel_debut'`
    );
    if (cols.length === 0) {
      await pool.execute(`
        ALTER TABLE abonnements
          ADD COLUMN gel_debut DATE NULL AFTER statut,
          ADD COLUMN gel_fin DATE NULL AFTER gel_debut
      `);
      console.log('Migration 002: gel_debut et gel_fin ajoutés à abonnements');
    }
  } catch (e) {
    console.error('Migration gel abonnements:', e.message);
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

  // Table presences (passage en caisse / scan badge)
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS presences (
        id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        passage_type VARCHAR(10) NOT NULL DEFAULT 'ENTREE' COMMENT 'ENTREE ou SORTIE',
        scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        scanned_by VARCHAR(50) NULL COMMENT 'admin ou coach qui a scanné',
        INDEX idx_user (user_id),
        INDEX idx_passage_type (passage_type),
        INDEX idx_scanned_at (scanned_at)
      )
    `);
    console.log('Migration: table presences créée.');
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration presences:', e.message);
  }

  try {
    const [cols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'presences' AND COLUMN_NAME = 'passage_type'`
    );
    if (cols.length === 0) {
      await pool.execute(`
        ALTER TABLE presences
          ADD COLUMN passage_type VARCHAR(10) NOT NULL DEFAULT 'ENTREE' COMMENT 'ENTREE ou SORTIE' AFTER user_id,
          ADD INDEX idx_passage_type (passage_type)
      `);
      console.log('Migration: passage_type ajouté à presences');
    }
  } catch (e) {
    console.error('Migration passage_type presences:', e.message);
  }

  // Table email_queue (file d'attente des emails)
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS email_queue (
        id VARCHAR(50) PRIMARY KEY,
        to_email VARCHAR(255) NOT NULL,
        subject VARCHAR(500) NOT NULL,
        html_body TEXT,
        text_body TEXT,
        type VARCHAR(50) NOT NULL DEFAULT 'generic',
        payload JSON NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        sent_at DATETIME NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        error_message TEXT NULL,
        INDEX idx_status (status),
        INDEX idx_created (created_at)
      )
    `);
    console.log('Migration: table email_queue créée.');
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration email_queue:', e.message);
  }

  // Table auth_login_attempts (verrouillage progressif des connexions)
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS auth_login_attempts (
        email VARCHAR(255) PRIMARY KEY,
        failed_attempts INT NOT NULL DEFAULT 0,
        lock_until DATETIME NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_lock_until (lock_until)
      )
    `);
    console.log('Migration: table auth_login_attempts créée.');
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration auth_login_attempts:', e.message);
  }

  // Table coach_ia_prompt_usage (quota prompts Coach IA pour forfait Trimestriel)
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS coach_ia_prompt_usage (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_created (user_id, created_at)
      )
    `);
    console.log('Migration: table coach_ia_prompt_usage créée.');
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration coach_ia_prompt_usage:', e.message);
  }

  // Historique des messages Coach IA
  try {
    await pool.execute(`
      CREATE TABLE IF NOT EXISTS coach_ia_messages (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        role ENUM('user', 'assistant') NOT NULL,
        content TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_created (user_id, created_at)
      )
    `);
    console.log('Migration: table coach_ia_messages créée.');
  } catch (e) {
    if (!e.message.includes('already exists')) console.error('Migration coach_ia_messages:', e.message);
  }

  // Séances : rappel envoyé (pour éviter doublons dans le cron)
  try {
    const [cols] = await pool.execute(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'seances' AND COLUMN_NAME = 'reminder_sent'`
    );
    if (cols.length === 0) {
      await pool.execute(`
        ALTER TABLE seances
          ADD COLUMN reminder_sent TINYINT(1) NOT NULL DEFAULT 0
      `);
      console.log('Migration: reminder_sent ajouté à seances');
    }
  } catch (e) {
    console.error('Migration reminder_sent:', e.message);
  }
}

module.exports = { runMigrations };
