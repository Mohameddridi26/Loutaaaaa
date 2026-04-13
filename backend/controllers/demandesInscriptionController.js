const pool = require('../config/database');
const { generateId, formatDate, calculateEndDate, generateNumeroMembre } = require('../utils/helpers');
const { runMigrations } = require('../runMigrations');
const { sendWelcome } = require('../utils/email');

const PENDING_INSCRIPTION_STATUSES = ['en_attente_validation', 'en_attente_pieces', 'en_attente'];

// Liste des demandes d'inscription (membres EN_ATTENTE) avec détails dossier (documents, pièces manquantes)
const getDemandesInscription = async (req, res) => {
  try {
    await runMigrations();

    const [cols] = await pool.execute(
      `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS 
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'statut_membre' LIMIT 1`
    );
    const hasStatutMembre = cols.length > 0;

    const userCols = hasStatutMembre
      ? 'id, nom, prenom, email, telephone, cin, created_at, date_of_birth, profile_photo_path, statut_membre, numero_membre'
      : 'id, nom, prenom, email, telephone, cin, created_at, date_of_birth, profile_photo_path';

    const [usersRows] = await pool.execute(
      `SELECT ${userCols} FROM users WHERE role = 'membre' ORDER BY created_at DESC`
    );

    const pendingPlaceholders = PENDING_INSCRIPTION_STATUSES.map(() => '?').join(',');
    const [pendingInscriptions] = await pool.execute(
      `SELECT i.id, i.user_id, i.date_soumission, i.type_abonnement_demande,
              i.certificat_medical, i.assurance, i.photo, i.methode_paiement,
              (SELECT GROUP_CONCAT(ipm.piece)
               FROM inscription_pieces_manquantes ipm
               WHERE ipm.inscription_id = i.id) AS pieces_manquantes_list
       FROM inscriptions i
       WHERE i.user_id IS NOT NULL
         AND i.statut IN (${pendingPlaceholders})
       ORDER BY i.date_soumission DESC, i.id DESC`,
      PENDING_INSCRIPTION_STATUSES
    );

    const latestPendingByUser = new Map();
    for (const ins of pendingInscriptions) {
      const key = String(ins.user_id || '').trim();
      if (!key || latestPendingByUser.has(key)) continue;
      latestPendingByUser.set(key, ins);
    }

    const demandes = [];

    for (const user of usersRows) {
      const userId = String(user.id);
      const latestPendingInscription = latestPendingByUser.get(userId) || null;

      const statutMembre = hasStatutMembre
        ? String(user.statut_membre || '').trim().toUpperCase()
        : '';
      const hasNumeroMembre = hasStatutMembre
        ? Boolean(String(user.numero_membre || '').trim())
        : false;
      const isActiveMember = hasStatutMembre && statutMembre === 'ACTIF';

      if (isActiveMember) {
        if (!latestPendingInscription || !latestPendingInscription.type_abonnement_demande) {
          continue;
        }
      } else {
        if (hasStatutMembre && hasNumeroMembre) {
          continue;
        }
        if (hasStatutMembre && statutMembre && statutMembre !== 'EN_ATTENTE') {
          continue;
        }
      }

      const demandeType = isActiveMember ? 'renouvellement' : 'inscription';

      demandes.push({
        id: userId,
        inscription_id: latestPendingInscription?.id || null,
        status: 'PENDING',
        demande_type: demandeType,
        nom: user.nom,
        prenom: user.prenom,
        email: user.email,
        profile_photo_path: user.profile_photo_path || null,
        telephone: user.telephone || null,
        cin: user.cin || null,
        type_abonnement: latestPendingInscription?.type_abonnement_demande || null,
        date_inscription: latestPendingInscription?.date_soumission
          ? String(latestPendingInscription.date_soumission).slice(0, 10)
          : null,
        date_of_birth: user.date_of_birth ? String(user.date_of_birth).slice(0, 10) : null,
        created_at: user.created_at ? String(user.created_at) : null,
        dossier: {
          certificat_medical: Boolean(latestPendingInscription?.certificat_medical),
          assurance: Boolean(latestPendingInscription?.assurance),
          photo: Boolean(latestPendingInscription?.photo),
          methode_paiement: latestPendingInscription?.methode_paiement || null,
          pieces_manquantes: latestPendingInscription?.pieces_manquantes_list
            ? String(latestPendingInscription.pieces_manquantes_list).split(',')
            : [],
        },
      });
    }

    demandes.sort((a, b) => {
      const dateA = String(a.date_inscription || a.created_at || '');
      const dateB = String(b.date_inscription || b.created_at || '');
      if (dateA === dateB) return 0;
      return dateA < dateB ? 1 : -1;
    });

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
      'SELECT id, nom, prenom, email, statut_membre, numero_membre FROM users WHERE id = ? AND role = ?',
      [userId, 'membre']
    );
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Demande non trouvée',
      });
    }

    const user = users[0];
    const pendingPlaceholders = PENDING_INSCRIPTION_STATUSES.map(() => '?').join(',');
    const [pendingInscriptions] = await pool.execute(
      `SELECT id, type_abonnement_demande
       FROM inscriptions
       WHERE user_id = ?
         AND statut IN (${pendingPlaceholders})
       ORDER BY date_soumission DESC, id DESC
       LIMIT 1`,
      [userId, ...PENDING_INSCRIPTION_STATUSES]
    );

    if (pendingInscriptions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Aucune demande en attente pour ce membre',
      });
    }

    const pendingInscription = pendingInscriptions[0];
    const typeDemande = pendingInscription.type_abonnement_demande || 'Mensuel';
    const tarifIdMap = { Mensuel: 'mensuel', Trimestriel: 'trimestriel', Annuel: 'annuel' };
    const tarif_id = tarifIdMap[typeDemande] || 'mensuel';

    const [tarifs] = await pool.execute('SELECT id, price FROM tarifs WHERE id = ?', [tarif_id]);
    const prix = tarifs[0] ? Number(tarifs[0].price) : 160;

    const isRenewalRequest = String(user.statut_membre || '').toUpperCase() === 'ACTIF';

    if (isRenewalRequest) {
      const [abonnementsExistants] = await pool.execute(
        "SELECT id, date_fin FROM abonnements WHERE user_id = ? AND statut = 'actif' AND date_fin >= CURDATE() ORDER BY date_fin DESC LIMIT 1",
        [userId]
      );

      let date_debut;
      let date_fin;

      if (abonnementsExistants.length > 0) {
        const abo = abonnementsExistants[0];
        const nouvelleDateFin = calculateEndDate(abo.date_fin, typeDemande);
        await pool.execute(
          `UPDATE abonnements
           SET tarif_id = ?, type = ?, prix = ?, date_fin = ?, statut = 'actif'
           WHERE id = ?`,
          [tarif_id, typeDemande, prix, nouvelleDateFin, abo.id]
        );
        date_debut = null;
        date_fin = nouvelleDateFin;
      } else {
        date_debut = formatDate(new Date());
        date_fin = calculateEndDate(date_debut, typeDemande);
        const abId = generateId('ab');
        await pool.execute(
          `INSERT INTO abonnements (id, user_id, tarif_id, type, prix, date_debut, date_fin, statut)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'actif')`,
          [abId, userId, tarif_id, typeDemande, prix, date_debut, date_fin]
        );
      }

      await pool.execute('UPDATE inscriptions SET statut = ? WHERE id = ?', ['valide', pendingInscription.id]);
      await pool.execute('DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?', [pendingInscription.id]);

      return res.json({
        success: true,
        message: 'Demande de renouvellement acceptée. Abonnement activé.',
        status: 'APPROVED',
        renouvellement: true,
        abonnement: {
          type: typeDemande,
          prix,
          date_debut,
          date_fin,
        },
      });
    }

    const numero_membre = user.numero_membre && String(user.numero_membre).trim()
      ? String(user.numero_membre).trim()
      : await generateNumeroMembre(pool);
    const date_debut = formatDate(new Date());
    const date_fin = calculateEndDate(date_debut, typeDemande);

    await pool.execute(
      'UPDATE users SET statut_membre = ?, numero_membre = ? WHERE id = ?',
      ['ACTIF', numero_membre, userId]
    );

    // Synchroniser le pipeline d'inscription: marquer les inscriptions en attente comme validées
    await pool.execute(
      'UPDATE inscriptions SET statut = ? WHERE id = ?',
      ['valide', pendingInscription.id]
    );

    // Nettoyer les pièces manquantes pour ce membre après validation
    await pool.execute(
      'DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?',
      [pendingInscription.id]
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

    const [users] = await pool.execute(
      'SELECT id, statut_membre FROM users WHERE id = ? AND role = ?',
      [userId, 'membre']
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Demande non trouvée',
      });
    }

    const pendingPlaceholders = PENDING_INSCRIPTION_STATUSES.map(() => '?').join(',');
    const [pendingInscriptions] = await pool.execute(
      `SELECT id
       FROM inscriptions
       WHERE user_id = ?
         AND statut IN (${pendingPlaceholders})
       ORDER BY date_soumission DESC, id DESC
       LIMIT 1`,
      [userId, ...PENDING_INSCRIPTION_STATUSES]
    );

    const isRenewalRequest = String(users[0].statut_membre || '').toUpperCase() === 'ACTIF';

    if (isRenewalRequest) {
      if (pendingInscriptions.length === 0) {
        return res.status(404).json({
          success: false,
          message: 'Aucune demande de renouvellement en attente',
        });
      }

      const pendingInscriptionId = pendingInscriptions[0].id;
      await pool.execute('UPDATE inscriptions SET statut = ? WHERE id = ?', ['rejete', pendingInscriptionId]);
      await pool.execute('DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?', [pendingInscriptionId]);

      return res.json({
        success: true,
        message: 'Demande de renouvellement refusée',
        status: 'REJECTED',
      });
    }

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

    if (pendingInscriptions.length > 0) {
      await pool.execute('UPDATE inscriptions SET statut = ? WHERE id = ?', ['rejete', pendingInscriptions[0].id]);
      await pool.execute('DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?', [pendingInscriptions[0].id]);
    }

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
