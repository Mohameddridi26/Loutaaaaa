-- =============================================================
-- FITZONE - FULL RESET + REBUILD + REALISTIC SEED
-- MySQL 8.x, InnoDB, utf8mb4
-- Test password for seeded users: Fitzone@123
-- =============================================================

SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS seances;
DROP TABLE IF EXISTS coach_specialites;
DROP TABLE IF EXISTS coach_salles;
DROP TABLE IF EXISTS disponibilites;
DROP TABLE IF EXISTS coaches;
DROP TABLE IF EXISTS abonnements;
DROP TABLE IF EXISTS abonnemens;
DROP TABLE IF EXISTS paiements;
DROP TABLE IF EXISTS inscription_pieces_manquantes;
DROP TABLE IF EXISTS inscriptions;
DROP TABLE IF EXISTS reports;
DROP TABLE IF EXISTS presences;
DROP TABLE IF EXISTS coach_ia_messages;
DROP TABLE IF EXISTS coach_ia_prompt_usage;
DROP TABLE IF EXISTS auth_login_attempts;
DROP TABLE IF EXISTS email_queue;
DROP TABLE IF EXISTS password_reset_codes;
DROP TABLE IF EXISTS password_reset_tokens;
DROP TABLE IF EXISTS carte_bancaire_test;
DROP TABLE IF EXISTS simuler;
DROP TABLE IF EXISTS tarif_features;
DROP TABLE IF EXISTS tarifs;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;


-- =============================================================
-- CORE TABLES
-- =============================================================

CREATE TABLE users (
    id VARCHAR(50) PRIMARY KEY,
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    sexe ENUM('homme', 'femme') NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'membre', 'coach') NOT NULL,
    telephone VARCHAR(20) NULL,
    cin VARCHAR(20) NULL,
    statut_membre ENUM('EN_ATTENTE', 'ACTIF', 'REFUSE') NULL DEFAULT NULL,
    numero_membre VARCHAR(20) NULL UNIQUE,
    date_of_birth DATE NULL,
    profile_photo_path VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_email (email),
    INDEX idx_users_role (role),
    INDEX idx_users_statut_membre (statut_membre),
    INDEX idx_users_date_of_birth (date_of_birth)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tarifs (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    price DECIMAL(10, 2) NOT NULL,
    period VARCHAR(20) NOT NULL,
    description TEXT,
    popular BOOLEAN DEFAULT FALSE,
    actif BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tarif_features (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tarif_id VARCHAR(50) NOT NULL,
    feature VARCHAR(255) NOT NULL,
    CONSTRAINT fk_tarif_features_tarif
        FOREIGN KEY (tarif_id) REFERENCES tarifs(id) ON DELETE CASCADE,
    INDEX idx_tarif_features_tarif_id (tarif_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE inscriptions (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NULL,
    nom VARCHAR(100) NOT NULL,
    prenom VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    telephone VARCHAR(20) NOT NULL,
    cin VARCHAR(20) NOT NULL,
    date_soumission DATE NOT NULL,
    statut ENUM('en_attente', 'en_attente_validation', 'en_attente_pieces', 'valide', 'rejete')
        NOT NULL DEFAULT 'en_attente_validation',
    pieces_manquantes TEXT NULL,
    certificat_medical BOOLEAN DEFAULT FALSE,
    assurance BOOLEAN DEFAULT FALSE,
    photo BOOLEAN DEFAULT FALSE,
    type_abonnement_demande ENUM('Mensuel', 'Trimestriel', 'Annuel') NULL,
    methode_paiement ENUM('carte_bancaire', 'virement', 'especes', 'cheque') NULL,
    photo_path VARCHAR(500) NULL,
    certificat_medical_path VARCHAR(500) NULL,
    assurance_path VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_inscriptions_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_inscriptions_user_id (user_id),
    INDEX idx_inscriptions_email (email),
    INDEX idx_inscriptions_statut (statut),
    INDEX idx_inscriptions_date_soumission (date_soumission)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE inscription_pieces_manquantes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    inscription_id VARCHAR(50) NOT NULL,
    piece VARCHAR(255) NOT NULL,
    CONSTRAINT fk_ipm_inscription
        FOREIGN KEY (inscription_id) REFERENCES inscriptions(id) ON DELETE CASCADE,
    INDEX idx_ipm_inscription_id (inscription_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE paiements (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NULL,
    inscription_id VARCHAR(50) NULL,
    methode ENUM('carte_bancaire', 'virement', 'especes', 'cheque') NOT NULL,
    details_json JSON NULL,
    numero_carte VARCHAR(19) NULL,
    date_expiration VARCHAR(5) NULL,
    cvv VARCHAR(4) NULL,
    titulaire VARCHAR(255) NULL,
    iban VARCHAR(34) NULL,
    bic VARCHAR(11) NULL,
    nom_banque VARCHAR(255) NULL,
    numero_cheque VARCHAR(50) NULL,
    date_echeance DATE NULL,
    montant DECIMAL(10, 2) NULL,
    note TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_paiements_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_paiements_inscription
        FOREIGN KEY (inscription_id) REFERENCES inscriptions(id) ON DELETE SET NULL,
    INDEX idx_paiements_user_id (user_id),
    INDEX idx_paiements_inscription_id (inscription_id),
    INDEX idx_paiements_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE abonnements (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    tarif_id VARCHAR(50) NOT NULL,
    type ENUM('Mensuel', 'Trimestriel', 'Annuel') NOT NULL,
    prix DECIMAL(10, 2) NOT NULL,
    date_debut DATE NOT NULL,
    date_fin DATE NOT NULL,
    statut ENUM('actif', 'expire', 'a_renouveler', 'suspendu') NOT NULL DEFAULT 'actif',
    gel_debut DATE NULL,
    gel_fin DATE NULL,
    renouvellement_auto BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_abonnements_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_abonnements_tarif
        FOREIGN KEY (tarif_id) REFERENCES tarifs(id) ON DELETE RESTRICT,
    INDEX idx_abonnements_user_id (user_id),
    INDEX idx_abonnements_statut (statut),
    INDEX idx_abonnements_date_fin (date_fin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coaches (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL UNIQUE,
    tel VARCHAR(20) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_coaches_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coach_specialites (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coach_id VARCHAR(50) NOT NULL,
    specialite VARCHAR(100) NOT NULL,
    CONSTRAINT fk_coach_specialites_coach
        FOREIGN KEY (coach_id) REFERENCES coaches(id) ON DELETE CASCADE,
    UNIQUE KEY uq_coach_specialite (coach_id, specialite),
    INDEX idx_coach_specialites_coach_id (coach_id),
    INDEX idx_coach_specialites_specialite (specialite)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE disponibilites (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coach_id VARCHAR(50) NOT NULL,
    jour_semaine TINYINT NOT NULL,
    heure_debut TIME NOT NULL,
    heure_fin TIME NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_disponibilites_coach
        FOREIGN KEY (coach_id) REFERENCES coaches(id) ON DELETE CASCADE,
    INDEX idx_disponibilites_coach_id (coach_id),
    INDEX idx_disponibilites_jour (jour_semaine),
    CHECK (jour_semaine >= 0 AND jour_semaine <= 6),
    CHECK (heure_debut < heure_fin)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coach_salles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    coach_id VARCHAR(50) NOT NULL,
    salle VARCHAR(100) NOT NULL,
    CONSTRAINT fk_coach_salles_coach
        FOREIGN KEY (coach_id) REFERENCES coaches(id) ON DELETE CASCADE,
    UNIQUE KEY uq_coach_salle (coach_id, salle),
    INDEX idx_coach_salles_coach_id (coach_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE seances (
    id VARCHAR(50) PRIMARY KEY,
    activite ENUM('musculation', 'crossfit', 'yoga', 'zumba', 'boxe', 'pilates') NOT NULL,
    coach_id VARCHAR(50) NOT NULL,
    salle VARCHAR(100) NOT NULL,
    date DATE NOT NULL,
    heure_debut TIME NOT NULL,
    heure_fin TIME NOT NULL,
    capacite_max INT DEFAULT 20,
    inscrits INT DEFAULT 0,
    completee BOOLEAN DEFAULT FALSE,
    reminder_sent TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_seances_coach
        FOREIGN KEY (coach_id) REFERENCES coaches(id) ON DELETE RESTRICT,
    INDEX idx_seances_coach_id (coach_id),
    INDEX idx_seances_date (date),
    INDEX idx_seances_activite (activite),
    INDEX idx_seances_completee (completee),
    INDEX idx_seances_reminder_sent (reminder_sent),
    CHECK (heure_debut < heure_fin),
    CHECK (capacite_max > 0),
    CHECK (inscrits >= 0),
    CHECK (inscrits <= capacite_max)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reservations (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    seance_id VARCHAR(50) NOT NULL,
    date_reservation DATE NOT NULL,
    present BOOLEAN DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_reservations_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_reservations_seance
        FOREIGN KEY (seance_id) REFERENCES seances(id) ON DELETE CASCADE,
    UNIQUE KEY uq_reservation_user_seance (user_id, seance_id),
    INDEX idx_reservations_user_id (user_id),
    INDEX idx_reservations_seance_id (seance_id),
    INDEX idx_reservations_date (date_reservation)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE reports (
    id VARCHAR(50) PRIMARY KEY,
    auteur_id VARCHAR(50) NOT NULL,
    auteur_role ENUM('membre', 'coach') NOT NULL,
    type ENUM('probleme_technique', 'probleme_seance', 'probleme_coach', 'probleme_equipement', 'autre') NOT NULL,
    titre VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    date_creation DATE NOT NULL,
    statut ENUM('en_attente', 'en_cours', 'resolu', 'rejete') NOT NULL DEFAULT 'en_attente',
    reponse_admin TEXT NULL,
    date_reponse DATE NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_reports_auteur
        FOREIGN KEY (auteur_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_reports_auteur (auteur_id),
    INDEX idx_reports_statut (statut),
    INDEX idx_reports_date_creation (date_creation)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE presences (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    passage_type ENUM('ENTREE', 'SORTIE') NOT NULL DEFAULT 'ENTREE',
    scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    scanned_by VARCHAR(50) NULL,
    CONSTRAINT fk_presences_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_presences_scanned_by
        FOREIGN KEY (scanned_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_presences_user (user_id),
    INDEX idx_presences_passage_type (passage_type),
    INDEX idx_presences_scanned_at (scanned_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================
-- SUPPORT TABLES
-- =============================================================

CREATE TABLE password_reset_tokens (
    id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    reset_code VARCHAR(6) NOT NULL,
    reset_token VARCHAR(255) NOT NULL UNIQUE,
    is_used BOOLEAN DEFAULT FALSE,
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_password_reset_tokens_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_prt_user_id (user_id),
    INDEX idx_prt_reset_code (reset_code),
    INDEX idx_prt_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE password_reset_codes (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    code VARCHAR(6) NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_prc_email (email),
    INDEX idx_prc_created_at (created_at),
    INDEX idx_prc_expires_at (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE email_queue (
    id VARCHAR(50) PRIMARY KEY,
    to_email VARCHAR(255) NOT NULL,
    subject VARCHAR(500) NOT NULL,
    html_body TEXT NULL,
    text_body TEXT NULL,
    type VARCHAR(50) NOT NULL DEFAULT 'generic',
    payload JSON NULL,
    status ENUM('pending', 'sent', 'failed') NOT NULL DEFAULT 'pending',
    sent_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    error_message TEXT NULL,
    INDEX idx_email_queue_status (status),
    INDEX idx_email_queue_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE auth_login_attempts (
    email VARCHAR(255) PRIMARY KEY,
    failed_attempts INT NOT NULL DEFAULT 0,
    lock_until DATETIME NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_auth_login_lock_until (lock_until)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coach_ia_prompt_usage (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_coach_ia_prompt_usage_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_coach_ia_prompt_usage_user_created (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE coach_ia_messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    role ENUM('user', 'assistant') NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_coach_ia_messages_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_coach_ia_messages_user_created (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE carte_bancaire_test (
    id VARCHAR(50) PRIMARY KEY,
    numero_carte VARCHAR(16) NOT NULL UNIQUE,
    titulaire VARCHAR(255) NOT NULL,
    date_expiration VARCHAR(5) NOT NULL,
    cvv VARCHAR(4) NOT NULL,
    solde_disponible DECIMAL(10, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_carte_numero (numero_carte)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE simuler (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    payload_json JSON NULL,
    note VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_simuler_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================
-- TRIGGERS
-- =============================================================

DELIMITER //
CREATE TRIGGER trg_after_reservation_insert
AFTER INSERT ON reservations
FOR EACH ROW
BEGIN
    UPDATE seances
    SET inscrits = inscrits + 1
    WHERE id = NEW.seance_id;
END//
DELIMITER ;

DELIMITER //
CREATE TRIGGER trg_after_reservation_delete
AFTER DELETE ON reservations
FOR EACH ROW
BEGIN
    UPDATE seances
    SET inscrits = GREATEST(0, inscrits - 1)
    WHERE id = OLD.seance_id;
END//
DELIMITER ;

DELIMITER //
CREATE TRIGGER trg_check_max_specialites
BEFORE INSERT ON coach_specialites
FOR EACH ROW
BEGIN
    DECLARE specialite_count INT;
    SELECT COUNT(*) INTO specialite_count
    FROM coach_specialites
    WHERE coach_id = NEW.coach_id;

    IF specialite_count >= 2 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Un coach ne peut avoir que 2 specialites maximum';
    END IF;
END//
DELIMITER ;

-- =============================================================
-- SEED DATA
-- =============================================================

-- Password hash for all seeded users = Fitzone@123
SET @seed_pwd_hash = '$2b$10$jV7WcSIKKhh5z1RVuJwPk.dCd/SOGdXmMGSBFaeoi.sXseJGoOHYy';

INSERT INTO tarifs (id, name, price, period, description, popular, actif) VALUES
('mensuel', 'Mensuel', 160.00, '/mois', 'Acces flexible sans engagement', 0, 1),
('trimestriel', 'Trimestriel', 420.00, '/3 mois', 'Bon equilibre prix and performance', 1, 1),
('annuel', 'Annuel', 1460.00, '/an', 'Meilleur rapport qualite prix', 0, 1);

INSERT INTO tarif_features (tarif_id, feature) VALUES
('mensuel', 'Acces illimite a la salle'),
('mensuel', 'Cours collectifs inclus'),
('mensuel', 'Vestiaires et douches'),
('mensuel', 'Application mobile'),
('trimestriel', 'Tout le forfait mensuel'),
('trimestriel', '1 seance coaching offerte'),
('trimestriel', 'Programme IA personnalise'),
('trimestriel', 'Gel abonnement 7 jours'),
('annuel', 'Tout le forfait trimestriel'),
('annuel', '4 seances coaching offertes'),
('annuel', 'Acces 24h sur 24'),
('annuel', 'Gel abonnement 30 jours');

INSERT INTO users (
    id, nom, prenom, sexe, email, password, role, telephone, cin,
    statut_membre, numero_membre, date_of_birth, profile_photo_path
) VALUES
('user-admin-001', 'Admin', 'Systeme', 'homme', 'admin@fitzone.tn', @seed_pwd_hash, 'admin', '20111111', NULL, NULL, NULL, '1988-01-10', NULL),
('user-coach-001', 'Ben', 'Youssef', 'homme', 'coach1@fitzone.tn', @seed_pwd_hash, 'coach', '55111111', NULL, NULL, NULL, '1992-05-17', '/uploads/profils/coach1.jpg'),
('user-coach-002', 'Trabelsi', 'Meriem', 'femme', 'coach2@fitzone.tn', @seed_pwd_hash, 'coach', '44111111', NULL, NULL, NULL, '1990-11-03', '/uploads/profils/coach2.jpg'),
('user-membre-001', 'Benali', 'Ahmed', 'homme', 'ahmed.benali@example.com', @seed_pwd_hash, 'membre', '52123456', '09912345', 'ACTIF', 'FIT-2026-0001', '1998-03-09', '/uploads/profils/member1.jpg'),
('user-membre-002', 'Trabelsi', 'Sara', 'femme', 'sara.trabelsi@example.com', @seed_pwd_hash, 'membre', '94123456', '14423456', 'ACTIF', 'FIT-2026-0002', '1997-07-21', '/uploads/profils/member2.jpg'),
('user-membre-003', 'Gharbi', 'Youssef', 'homme', 'youssef.gharbi@example.com', @seed_pwd_hash, 'membre', '23123456', '18834567', 'EN_ATTENTE', NULL, '2001-01-14', '/uploads/profils/member3.jpg'),
('user-membre-004', 'Kefi', 'Lina', 'femme', 'lina.kefi@example.com', @seed_pwd_hash, 'membre', '49123456', '04445678', 'ACTIF', 'FIT-2026-0003', '1999-09-30', '/uploads/profils/member4.jpg');

INSERT INTO coaches (id, user_id, tel) VALUES
('coach-001', 'user-coach-001', '55111111'),
('coach-002', 'user-coach-002', '44111111');

INSERT INTO coach_specialites (coach_id, specialite) VALUES
('coach-001', 'musculation'),
('coach-001', 'cardio'),
('coach-002', 'yoga'),
('coach-002', 'pilates');

INSERT INTO coach_salles (coach_id, salle) VALUES
('coach-001', 'Salle A'),
('coach-001', 'Salle B'),
('coach-002', 'Salle C');

INSERT INTO disponibilites (coach_id, jour_semaine, heure_debut, heure_fin) VALUES
('coach-001', 1, '08:00:00', '12:00:00'),
('coach-001', 3, '14:00:00', '19:00:00'),
('coach-002', 2, '09:00:00', '13:00:00'),
('coach-002', 4, '16:00:00', '20:00:00');

INSERT INTO inscriptions (
    id, user_id, nom, prenom, email, telephone, cin, date_soumission, statut,
    pieces_manquantes, certificat_medical, assurance, photo,
    type_abonnement_demande, methode_paiement,
    photo_path, certificat_medical_path, assurance_path
) VALUES
('ins-001', 'user-membre-001', 'Benali', 'Ahmed', 'ahmed.benali@example.com', '52123456', '09912345', '2026-03-01', 'valide', NULL, 1, 1, 1, 'Trimestriel', 'carte_bancaire', '/uploads/photos/ins-001.jpg', '/uploads/certificats/ins-001.pdf', '/uploads/assurances/ins-001.pdf'),
('ins-002', 'user-membre-002', 'Trabelsi', 'Sara', 'sara.trabelsi@example.com', '94123456', '14423456', '2026-02-20', 'valide', NULL, 1, 1, 1, 'Annuel', 'virement', '/uploads/photos/ins-002.jpg', '/uploads/certificats/ins-002.pdf', '/uploads/assurances/ins-002.pdf'),
('ins-003', 'user-membre-003', 'Gharbi', 'Youssef', 'youssef.gharbi@example.com', '23123456', '18834567', '2026-04-10', 'en_attente_pieces', 'Assurance', 1, 0, 1, 'Mensuel', 'cheque', '/uploads/photos/ins-003.jpg', '/uploads/certificats/ins-003.pdf', NULL),
('ins-004', 'user-membre-004', 'Kefi', 'Lina', 'lina.kefi@example.com', '49123456', '04445678', '2026-04-11', 'en_attente_validation', NULL, 1, 1, 1, 'Mensuel', 'especes', '/uploads/photos/ins-004.jpg', '/uploads/certificats/ins-004.pdf', '/uploads/assurances/ins-004.pdf');

INSERT INTO inscription_pieces_manquantes (inscription_id, piece) VALUES
('ins-003', 'Assurance');

INSERT INTO paiements (
    user_id, inscription_id, methode, details_json,
    numero_carte, date_expiration, titulaire,
    nom_banque, numero_cheque,
    montant, note
) VALUES
(
    'user-membre-001',
    'ins-001',
    'carte_bancaire',
    JSON_OBJECT(
        'paymee', JSON_OBJECT('status', 'SUCCESS', 'token', 'pym_tok_1001', 'payment_status', TRUE, 'order_id', 'FIT-ORD-1001'),
        'source', 'seed'
    ),
    '4444',
    '12/28',
    'Ahmed Benali',
    NULL,
    NULL,
    420.00,
    'Paiement valide carte bancaire'
),
(
    'user-membre-002',
    'ins-002',
    'virement',
    JSON_OBJECT('source', 'seed', 'bank_ref', 'VIR-2026-0009', 'status', 'PAID'),
    NULL,
    NULL,
    'Sara Trabelsi',
    'Banque de Tunisie',
    NULL,
    1460.00,
    'Virement confirme'
),
(
    'user-membre-003',
    'ins-003',
    'cheque',
    JSON_OBJECT('source', 'seed', 'status', 'PENDING_REVIEW'),
    NULL,
    NULL,
    'Youssef Gharbi',
    NULL,
    'CHQ-2026-3301',
    160.00,
    'Cheque en attente de verification'
);

INSERT INTO abonnements (
    id, user_id, tarif_id, type, prix,
    date_debut, date_fin, statut, gel_debut, gel_fin
) VALUES
('ab-001', 'user-membre-001', 'trimestriel', 'Trimestriel', 420.00, '2026-03-01', '2026-06-01', 'actif', NULL, NULL),
('ab-002', 'user-membre-002', 'annuel', 'Annuel', 1460.00, '2026-02-20', '2027-02-20', 'actif', NULL, NULL),
('ab-003', 'user-membre-004', 'mensuel', 'Mensuel', 160.00, '2026-03-01', '2026-04-01', 'a_renouveler', NULL, NULL);

INSERT INTO seances (
    id, activite, coach_id, salle, date,
    heure_debut, heure_fin, capacite_max, completee, reminder_sent
) VALUES
('s-001', 'musculation', 'coach-001', 'Salle A', '2026-04-20', '18:00:00', '19:00:00', 20, 0, 0),
('s-002', 'crossfit', 'coach-001', 'Salle B', '2026-04-21', '19:00:00', '20:00:00', 16, 0, 0),
('s-003', 'yoga', 'coach-002', 'Salle C', '2026-04-20', '17:00:00', '18:00:00', 18, 0, 0),
('s-004', 'pilates', 'coach-002', 'Salle C', '2026-04-22', '18:30:00', '19:30:00', 18, 0, 0);

INSERT INTO reservations (id, user_id, seance_id, date_reservation, present) VALUES
('res-001', 'user-membre-001', 's-001', '2026-04-14', NULL),
('res-002', 'user-membre-002', 's-001', '2026-04-14', NULL),
('res-003', 'user-membre-004', 's-003', '2026-04-15', NULL);

INSERT INTO reports (
    id, auteur_id, auteur_role, type, titre, description,
    date_creation, statut, reponse_admin, date_reponse
) VALUES
(
    'rep-001',
    'user-membre-001',
    'membre',
    'probleme_equipement',
    'Tapis roulant hors service',
    'Le tapis roulant numero 3 affiche une erreur moteur.',
    '2026-04-12',
    'en_attente',
    NULL,
    NULL
),
(
    'rep-002',
    'user-coach-001',
    'coach',
    'probleme_seance',
    'Conflit de reservation salle',
    'Deux groupes ont ete programmes en meme temps dans Salle B.',
    '2026-04-13',
    'en_cours',
    'Verification planning en cours par admin.',
    '2026-04-13'
);

INSERT INTO presences (id, user_id, passage_type, scanned_at, scanned_by) VALUES
('pr-001', 'user-membre-001', 'ENTREE', '2026-04-14 08:02:00', 'user-admin-001'),
('pr-002', 'user-membre-001', 'SORTIE', '2026-04-14 09:35:00', 'user-admin-001'),
('pr-003', 'user-membre-002', 'ENTREE', '2026-04-14 10:10:00', 'user-admin-001');

INSERT INTO coach_ia_prompt_usage (user_id, created_at) VALUES
('user-membre-001', '2026-04-14 10:30:00'),
('user-membre-001', '2026-04-14 10:35:00'),
('user-membre-002', '2026-04-14 11:05:00');

INSERT INTO coach_ia_messages (user_id, role, content, created_at) VALUES
('user-membre-001', 'user', 'Je veux un plan prise de masse 3 jours.', '2026-04-14 10:30:00'),
('user-membre-001', 'assistant', 'Voici un plan full body 3 jours avec progression sur 8 semaines.', '2026-04-14 10:30:05'),
('user-membre-002', 'user', 'Donne moi un plan nutrition pour perte de poids.', '2026-04-14 11:05:00'),
('user-membre-002', 'assistant', 'Commence par un deficit leger et 1.8g proteines par kilo.', '2026-04-14 11:05:07');

INSERT INTO carte_bancaire_test (id, numero_carte, titulaire, date_expiration, cvv, solde_disponible) VALUES
('cbt-1', '1111222233334444', 'Titulaire Test 1', '12/28', '123', 500.00),
('cbt-2', '5555666677778888', 'Titulaire Test 2', '06/27', '456', 50.00),
('cbt-3', '9999000011112222', 'Titulaire Test 3', '01/30', '789', 1000.00);

INSERT INTO simuler (payload_json, note) VALUES
(JSON_OBJECT('source', 'seed', 'example', TRUE), 'Ligne de test legacy');

INSERT INTO password_reset_codes (email, code, expires_at, created_at) VALUES
('youssef.gharbi@example.com', '123456', DATE_ADD(NOW(), INTERVAL 10 MINUTE), NOW());

INSERT INTO email_queue (id, to_email, subject, html_body, text_body, type, payload, status) VALUES
(
    'eq-001',
    'ahmed.benali@example.com',
    'Bienvenue chez Fit Zone',
    '<p>Bienvenue Ahmed, votre compte est actif.</p>',
    'Bienvenue Ahmed, votre compte est actif.',
    'welcome',
    JSON_OBJECT('user_id', 'user-membre-001'),
    'pending'
);

-- Convenience indexes often used by backend query patterns
CREATE INDEX idx_seances_coach_date ON seances(coach_id, date);
CREATE INDEX idx_reservations_user_date ON reservations(user_id, date_reservation);
CREATE INDEX idx_abonnements_user_statut ON abonnements(user_id, statut);

-- End of script
