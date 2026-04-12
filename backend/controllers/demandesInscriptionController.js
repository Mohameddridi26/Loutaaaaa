const pool = require('../config/database');
const { generateId, formatDate, calculateEndDate, generateNumeroMembre } = require('../utils/helpers');
const { runMigrations } = require('../runMigrations');
const { sendWelcome } = require('../utils/email');

// Liste des demandes d'inscription (membres EN_ATTENTE) avec détails dossier (documents, pièces manquantes)
const getDemandesInscription = async (req, res) => {
  try {
    await runMigrations();

    const [cols] = await pool.execute(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'statut_membre' LIMIT 1`
    );
    const hasStatutMembre = cols.length > 0;

    const statutCondition = hasStatutMembre
      ? "(u.statut_membre = 'EN_ATTENTE' OR u.statut_membre IS NULL OR u.statut_membre = '')"
      : "1=1";
    const numeroCondition = hasStatutMembre
      ? "AND (u.numero_membre IS NULL OR u.numero_membre = '')"
      : "";

    let rows;
    try {
      [rows] = await pool.execute(`
        SELECT u.id, u.nom, u.prenom, u.email, u.telephone, u.cin, u.created_at, u.profile_photo_path,
          i.id AS inscription_id,
          i.date_soumission AS date_inscription,
          i.type_abonnement_demande AS type_abonnement,
          i.certificat_medical,
          i.assurance,
          i.photo,
          i.methode_paiement,
          (SELECT GROUP_CONCAT(ipm.piece) FROM inscription_pieces_manquantes ipm WHERE ipm.inscription_id = i.id) AS pieces_manquantes_list
        FROM users u
        LEFT JOIN inscriptions i ON i.user_id = u.id
        LEFT JOIN inscriptions i2 ON i2.user_id = u.id AND i.id IS NOT NULL AND (i2.date_soumission > i.date_soumission OR (i2.date_soumission = i.date_soumission AND i2.id > i.id))
        WHERE u.role = 'membre'
          AND ${statutCondition}
          ${numeroCondition}
          AND i2.id IS NULL
        ORDER BY u.created_at DESC
      `);
    } catch (queryErr) {
      console.error('getDemandesInscription query fallback:', queryErr.message);
      const userCols = hasStatutMembre
        ? 'id, nom, prenom, email, telephone, cin, created_at, statut_membre, numero_membre'
        : 'id, nom, prenom, email, telephone, cin, created_at';
      const [usersAll] = await pool.execute(
        `SELECT ${userCols} FROM users WHERE role = 'membre' ORDER BY created_at DESC`
      );
      const users = hasStatutMembre
        ? usersAll.filter((u) => (u.statut_membre === 'EN_ATTENTE' || !u.statut_membre) && !u.numero_membre)
        : usersAll;
      let allInscriptions = [];
      try {
        const [insRows] = await pool.execute(
          `SELECT i.* FROM inscriptions i WHERE i.user_id IS NOT NULL ORDER BY i.date_soumission DESC`
        );
        const withPieces = await Promise.all(
          insRows.map(async (ins) => {
            let list = null;
            try {
              const [p] = await pool.execute('SELECT piece FROM inscription_pieces_manquantes WHERE inscription_id = ?', [ins.id]);
              list = p.length ? p.map((x) => x.piece).join(',') : null;
            } catch (_) {}
            return { ...ins, pieces_manquantes_list: list };
          })
        );
        allInscriptions = withPieces;
      } catch (_) {}
      const byUser = {};
      allInscriptions.forEach((ins) => {
        if (!byUser[ins.user_id] || String(ins.date_soumission) > String(byUser[ins.user_id].date_soumission)) byUser[ins.user_id] = ins;
      });
      rows = users.map((u) => {
        const i = byUser[u.id];
        return {
          ...u,
          profile_photo_path: u.profile_photo_path || null,
          inscription_id: i?.id,
          date_inscription: i?.date_soumission,
          type_abonnement: i?.type_abonnement_demande,
          certificat_medical: i?.certificat_medical,
          assurance: i?.assurance,
          photo: i?.photo,
          methode_paiement: i?.methode_paiement,
          pieces_manquantes_list: i?.pieces_manquantes_list,
        };
      });
    }

    const demandes = rows.map((r) => ({
      id: r.id,
      status: 'PENDING',
      nom: r.nom,
      prenom: r.prenom,
      email: r.email,
      profile_photo_path: r.profile_photo_path || null,
      telephone: r.telephone || null,
      cin: r.cin || null,
      type_abonnement: r.type_abonnement || null,
      date_inscription: r.date_inscription ? String(r.date_inscription).slice(0, 10) : null,
      created_at: r.created_at ? String(r.created_at) : null,
      dossier: {
        certificat_medical: Boolean(r.certificat_medical),
        assurance: Boolean(r.assurance),
        photo: Boolean(r.photo),
        methode_paiement: r.methode_paiement || null,
        pieces_manquantes: r.pieces_manquantes_list ? r.pieces_manquantes_list.split(',') : [],
      },
    }));

    res.json({ success: true, demandes });
  } catch (error) {
    console.error('Erreur getDemandesInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

// Accepter une demande : ACTIF + numéro membre + abonnement actif
const acceptDemande = async (req, res) => {
  try {
    const { userId } = req.params;

    const [users] = await pool.execute(
      'SELECT id, nom, prenom, email FROM users WHERE id = ? AND role = ?',
      [userId, 'membre']
    );
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Demande non trouvée',
      });
    }

    const [statutRow] = await pool.execute(
      'SELECT statut_membre FROM users WHERE id = ?',
      [userId]
    );
    if (statutRow[0].statut_membre === 'ACTIF') {
      return res.status(400).json({
        success: false,
        message: 'Ce membre est déjà actif',
      });
    }

    const [inscriptions] = await pool.execute(
      'SELECT type_abonnement_demande FROM inscriptions WHERE user_id = ? ORDER BY date_soumission DESC LIMIT 1',
      [userId]
    );
    const typeDemande = inscriptions[0]?.type_abonnement_demande || 'Mensuel';
    const tarifIdMap = { Mensuel: 'mensuel', Trimestriel: 'trimestriel', Annuel: 'annuel' };
    const tarif_id = tarifIdMap[typeDemande] || 'mensuel';

    const [tarifs] = await pool.execute('SELECT id, price FROM tarifs WHERE id = ?', [tarif_id]);
    const prix = tarifs[0] ? Number(tarifs[0].price) : 160;

    const numero_membre = await generateNumeroMembre(pool);
    const date_debut = formatDate(new Date());
    const date_fin = calculateEndDate(date_debut, typeDemande);

    await pool.execute(
      'UPDATE users SET statut_membre = ?, numero_membre = ? WHERE id = ?',
      ['ACTIF', numero_membre, userId]
    );

    // Synchroniser le pipeline d'inscription: marquer les inscriptions en attente comme validées
    await pool.execute(
      `UPDATE inscriptions
       SET statut = 'valide'
       WHERE user_id = ? AND statut IN ('en_attente_validation', 'en_attente_pieces', 'en_attente')`,
      [userId]
    );

    // Nettoyer les pièces manquantes pour ce membre après validation
    await pool.execute(
      `DELETE ipm FROM inscription_pieces_manquantes ipm
       INNER JOIN inscriptions i ON i.id = ipm.inscription_id
       WHERE i.user_id = ?`,
      [userId]
    );

    const abId = generateId('ab');
    await pool.execute(
      `INSERT INTO abonnements (id, user_id, tarif_id, type, prix, date_debut, date_fin, statut)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'actif')`,
      [abId, userId, tarif_id, typeDemande, prix, date_debut, date_fin]
    );

    const [userRow] = await pool.execute('SELECT email, prenom FROM users WHERE id = ?', [userId]);
    if (userRow.length > 0 && userRow[0].email) {
      sendWelcome(userRow[0].email, userRow[0].prenom || null, numero_membre).catch(() => {});
    }

    res.json({
      success: true,
      message: 'Demande acceptée. Abonnement actif créé.',
      status: 'APPROVED',
      membre: {
        id: userId,
        numero_membre,
        date_debut,
        date_fin,
      },
    });
  } catch (error) {
    console.error('Erreur acceptDemande:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

// Refuser une demande
const refuseDemande = async (req, res) => {
  try {
    const { userId } = req.params;

    const [result] = await pool.execute(
      'UPDATE users SET statut_membre = ? WHERE id = ? AND role = ?',
      ['REFUSE', userId, 'membre']
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Demande non trouvée',
      });
    }

    // Synchroniser le pipeline d'inscription: marquer les inscriptions en attente comme rejetées
    await pool.execute(
      `UPDATE inscriptions
       SET statut = 'rejete'
       WHERE user_id = ? AND statut IN ('en_attente_validation', 'en_attente_pieces', 'en_attente')`,
      [userId]
    );

    res.json({
      success: true,
      message: 'Demande refusée',
      status: 'REJECTED',
    });
  } catch (error) {
    console.error('Erreur refuseDemande:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

module.exports = {
  getDemandesInscription,
  acceptDemande,
  refuseDemande,
};
