const pool = require('../config/database');
const { generateId, formatDate, calculateEndDate } = require('../utils/helpers');

// Documents du membre connecté (inscription validée avec chemins)
const getMyDocuments = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Non authentifié' });
    }
    const [rows] = await pool.execute(
      `SELECT id, nom, prenom, email, date_soumission, certificat_medical, assurance, photo,
              photo_path, certificat_medical_path, assurance_path
       FROM inscriptions
       WHERE user_id = ? AND statut = 'valide'
       ORDER BY date_soumission DESC LIMIT 1`,
      [userId]
    );
    if (rows.length === 0) {
      return res.json({ success: true, inscription: null });
    }
    res.json({ success: true, inscription: rows[0] });
  } catch (error) {
    console.error('Erreur getMyDocuments:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Obtenir toutes les inscriptions (admin)
const getAllInscriptions = async (req, res) => {
  try {
    let inscriptions = [];
    try {
      const [rows] = await pool.execute(`
        SELECT i.*,
          u.profile_photo_path AS user_profile_photo_path,
          GROUP_CONCAT(ipm.piece) as pieces_manquantes_list
        FROM inscriptions i
        LEFT JOIN users u ON u.id = i.user_id
        LEFT JOIN inscription_pieces_manquantes ipm ON i.id = ipm.inscription_id
        GROUP BY i.id
        ORDER BY i.date_soumission DESC
      `);
      inscriptions = rows;
    } catch (queryErr) {
      // Compatibilité si la colonne profile_photo_path n'existe pas encore
      const [rows] = await pool.execute(`
        SELECT i.*, 
          GROUP_CONCAT(ipm.piece) as pieces_manquantes_list
        FROM inscriptions i
        LEFT JOIN inscription_pieces_manquantes ipm ON i.id = ipm.inscription_id
        GROUP BY i.id
        ORDER BY i.date_soumission DESC
      `);
      inscriptions = rows;
    }

    // Parser les pièces manquantes
    const inscriptionsWithPieces = inscriptions.map(ins => ({
      ...ins,
      piecesManquantes: ins.pieces_manquantes_list 
        ? ins.pieces_manquantes_list.split(',') 
        : [],
      user_profile_photo_path: ins.user_profile_photo_path ?? null,
    }));

    res.json({
      success: true,
      inscriptions: inscriptionsWithPieces
    });
  } catch (error) {
    console.error('Erreur getAllInscriptions:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Créer une inscription
const createInscription = async (req, res) => {
  try {
    const {
      user_id,
      nom, prenom, email, telephone, cin,
      certificat_medical, assurance, photo,
      type_abonnement_demande, methode_paiement,
      photo_path, certificat_medical_path, assurance_path
    } = req.body;

    const id = generateId('ins');
    const dateSoumission = formatDate(new Date());

    // Déterminer le statut initial
    let statut = 'en_attente_validation';
    const piecesManquantes = [];

    if (!certificat_medical) piecesManquantes.push('Certificat médical');
    if (!assurance) piecesManquantes.push('Assurance');
    if (!photo) piecesManquantes.push('Photo');

    if (piecesManquantes.length > 0) {
      statut = 'en_attente_pieces';
    }

    const pathPhoto = photo_path ?? null;
    const pathCertificat = certificat_medical_path ?? null;
    const pathAssurance = assurance_path ?? null;

    const baseValues = [
      id, user_id || null, nom || '', prenom || '', email || '', telephone || '', cin || '',
      dateSoumission, statut,
      certificat_medical ? 1 : 0, assurance ? 1 : 0, photo ? 1 : 0,
      type_abonnement_demande || null, methode_paiement || null,
    ];

    try {
      await pool.execute(
        `INSERT INTO inscriptions (
          id, user_id, nom, prenom, email, telephone, cin,
          date_soumission, statut,
          certificat_medical, assurance, photo,
          type_abonnement_demande, methode_paiement,
          photo_path, certificat_medical_path, assurance_path
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [...baseValues, pathPhoto, pathCertificat, pathAssurance]
      );
    } catch (insertErr) {
      const msg = (insertErr.message || '').toLowerCase();
      if (msg.includes('unknown column')) {
        await pool.execute(
          `INSERT INTO inscriptions (
            id, user_id, nom, prenom, email, telephone, cin,
            date_soumission, statut,
            certificat_medical, assurance, photo,
            type_abonnement_demande, methode_paiement
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          baseValues
        );
      } else {
        throw insertErr;
      }
    }

    // Insérer les pièces manquantes
    if (piecesManquantes.length > 0) {
      const values = piecesManquantes.map(piece => [id, piece]);
      await pool.query(
        'INSERT INTO inscription_pieces_manquantes (inscription_id, piece) VALUES ?',
        [values]
      );
    }

    res.status(201).json({
      success: true,
      message: 'Inscription créée avec succès',
      inscription: { id, statut, piecesManquantes }
    });
  } catch (error) {
    console.error('Erreur createInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
      code: error.code
    });
  }
};

// Valider une inscription (admin)
const validateInscription = async (req, res) => {
  try {
    const { id } = req.params;

    const [inscriptions] = await pool.execute(
      'SELECT * FROM inscriptions WHERE id = ?',
      [id]
    );

    if (inscriptions.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Inscription non trouvée'
      });
    }

    const inscription = inscriptions[0];

    // Vérifier le certificat médical
    if (!inscription.certificat_medical) {
      await pool.execute(
        'UPDATE inscriptions SET statut = ?, pieces_manquantes = ? WHERE id = ?',
        ['en_attente_pieces', 'Certificat médical', id]
      );
      return res.status(400).json({
        success: false,
        message: 'Le certificat médical est obligatoire'
      });
    }

    // Valider l'inscription
    await pool.execute(
      'UPDATE inscriptions SET statut = ? WHERE id = ?',
      ['valide', id]
    );

    // Supprimer les pièces manquantes
    await pool.execute(
      'DELETE FROM inscription_pieces_manquantes WHERE inscription_id = ?',
      [id]
    );

    // Si demande d'abonnement d'un membre existant (user_id + type_abonnement_demande) : renouveler l'existant ou créer
    if (inscription.user_id && inscription.type_abonnement_demande) {
      const typeDemande = inscription.type_abonnement_demande;
      const tarifIdMap = { Mensuel: 'mensuel', Trimestriel: 'trimestriel', Annuel: 'annuel' };
      const tarif_id = tarifIdMap[typeDemande] || 'mensuel';
      const [tarifs] = await pool.execute('SELECT id, price FROM tarifs WHERE id = ?', [tarif_id]);
      const prix = tarifs[0] ? Number(tarifs[0].price) : 160;

      const [abonnementsExistants] = await pool.execute(
        "SELECT id, date_fin FROM abonnements WHERE user_id = ? AND statut = 'actif' ORDER BY date_fin DESC LIMIT 1",
        [inscription.user_id]
      );

      if (abonnementsExistants.length > 0) {
        const abo = abonnementsExistants[0];
        const nouvelleDateFin = calculateEndDate(abo.date_fin, typeDemande);
        await pool.execute(
          `UPDATE abonnements SET tarif_id = ?, type = ?, prix = ?, date_fin = ?, statut = 'actif' WHERE id = ?`,
          [tarif_id, typeDemande, prix, nouvelleDateFin, abo.id]
        );
      } else {
        const date_debut = formatDate(new Date());
        const date_fin = calculateEndDate(date_debut, typeDemande);
        const abId = generateId('ab');
        await pool.execute(
          `INSERT INTO abonnements (id, user_id, tarif_id, type, prix, date_debut, date_fin, statut)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'actif')`,
          [abId, inscription.user_id, tarif_id, typeDemande, prix, date_debut, date_fin]
        );
      }
    }

    res.json({
      success: true,
      message: 'Inscription validée avec succès'
    });
  } catch (error) {
    console.error('Erreur validateInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Rejeter une inscription (admin)
const rejectInscription = async (req, res) => {
  try {
    const { id } = req.params;
    const { raison } = req.body;

    await pool.execute(
      'UPDATE inscriptions SET statut = ? WHERE id = ?',
      ['rejete', id]
    );

    res.json({
      success: true,
      message: 'Inscription rejetée'
    });
  } catch (error) {
    console.error('Erreur rejectInscription:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  getMyDocuments,
  getAllInscriptions,
  createInscription,
  validateInscription,
  rejectInscription
};
