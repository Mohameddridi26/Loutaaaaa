const pool = require('../config/database');
const { generateId, formatDate, calculateEndDate } = require('../utils/helpers');

async function syncExpiredAbonnementsStatuses() {
  // Toute souscription active dont la date de fin est passée passe automatiquement à "à renouveler".
  await pool.execute(
    `UPDATE abonnements
     SET statut = 'a_renouveler'
     WHERE statut = 'actif'
       AND date_fin < CURDATE()`
  );

  // Si 4 jours se sont écoulés après la date de fin sans renouvellement, le statut devient "expire".
  await pool.execute(
    `UPDATE abonnements
     SET statut = 'expire'
     WHERE statut = 'a_renouveler'
       AND date_fin <= DATE_SUB(CURDATE(), INTERVAL 4 DAY)`
  );
}

// Obtenir tous les abonnements
const getAllAbonnements = async (req, res) => {
  try {
    await syncExpiredAbonnementsStatuses();

    const [abonnements] = await pool.execute(`
      SELECT a.*, 
        CONCAT(u.prenom, ' ', u.nom) as membre_nom,
        u.email as membre_email,
        u.telephone as membre_tel,
        u.sexe as membre_sexe,
        u.profile_photo_path as membre_profile_photo_path,
        (SELECT i.methode_paiement FROM inscriptions i 
         WHERE i.user_id = a.user_id AND i.statut = 'valide' 
         ORDER BY i.date_soumission DESC LIMIT 1) as methode_paiement
      FROM abonnements a
      JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
    `);

    res.json({
      success: true,
      abonnements
    });
  } catch (error) {
    console.error('Erreur getAllAbonnements:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Obtenir l'abonnement d'un membre
const getAbonnementByUserId = async (req, res) => {
  try {
    const { userId } = req.params;

    await syncExpiredAbonnementsStatuses();

    if (req.user.role === 'membre' && req.user.id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'Vous ne pouvez consulter que votre propre abonnement.',
      });
    }

    const [abonnements] = await pool.execute(
      `SELECT a.*, t.name as tarif_name, t.price as tarif_price
      FROM abonnements a
      JOIN tarifs t ON a.tarif_id = t.id
      WHERE a.user_id = ? AND a.statut IN ('actif', 'suspendu', 'a_renouveler', 'expire')
      ORDER BY
        CASE
          WHEN a.statut = 'actif' THEN 1
          WHEN a.statut = 'suspendu' THEN 2
          WHEN a.statut = 'a_renouveler' THEN 3
          WHEN a.statut = 'expire' THEN 4
          ELSE 5
        END,
        a.date_fin DESC
      LIMIT 1`,
      [userId]
    );

    if (abonnements.length === 0) {
      return res.json({
        success: true,
        abonnement: null
      });
    }

    res.json({
      success: true,
      abonnement: abonnements[0]
    });
  } catch (error) {
    console.error('Erreur getAbonnementByUserId:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Créer un abonnement
const createAbonnement = async (req, res) => {
  try {
    const { user_id, tarif_id, type, prix, date_debut } = req.body;

    // Un membre ne peut créer qu'un abonnement pour lui-même
    if (req.user.role === 'membre') {
      if (user_id !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: 'Vous ne pouvez créer un abonnement que pour votre propre compte.'
        });
      }
    }

    const id = generateId('ab');
    const dateDebut = date_debut || formatDate(new Date());
    const dateFin = calculateEndDate(dateDebut, type);

    await pool.execute(
      `INSERT INTO abonnements (
        id, user_id, tarif_id, type, prix, date_debut, date_fin, statut
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'actif')`,
      [id, user_id, tarif_id, type, prix, dateDebut, dateFin]
    );

    res.status(201).json({
      success: true,
      message: 'Abonnement créé avec succès',
      abonnement: { id, date_debut: dateDebut, date_fin: dateFin }
    });
  } catch (error) {
    console.error('Erreur createAbonnement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Mettre à jour un abonnement (statut, etc.)
const updateAbonnement = async (req, res) => {
  try {
    const { id } = req.params;
    const { statut } = req.body;

    const [abonnements] = await pool.execute(
      'SELECT * FROM abonnements WHERE id = ?',
      [id]
    );

    if (abonnements.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Abonnement non trouvé'
      });
    }

    const abonnement = abonnements[0];
    if (statut === 'suspendu' && abonnement.type === 'Mensuel') {
      return res.status(400).json({
        success: false,
        message: 'La suspension n\'est pas autorisée pour les abonnements Mensuel. Utilisez le gel pour les forfaits Trimestriel et Annuel.'
      });
    }

    if (statut) {
      await pool.execute(
        'UPDATE abonnements SET statut = ? WHERE id = ?',
        [statut, id]
      );
    }

    res.json({
      success: true,
      message: 'Abonnement mis à jour'
    });
  } catch (error) {
    console.error('Erreur updateAbonnement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Mettre un abonnement en gel (suspension temporaire) — Trimestriel et Annuel uniquement
const startGel = async (req, res) => {
  try {
    const { id } = req.params;
    const { date_debut_gel, date_fin_gel } = req.body;

    if (!date_debut_gel || !date_fin_gel) {
      return res.status(400).json({
        success: false,
        message: 'Les dates de début et fin du gel sont requises'
      });
    }

    const [abonnements] = await pool.execute(
      'SELECT * FROM abonnements WHERE id = ?',
      [id]
    );

    if (abonnements.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Abonnement non trouvé'
      });
    }

    const abonnement = abonnements[0];
    const type = abonnement.type;

    if (type !== 'Trimestriel' && type !== 'Annuel') {
      return res.status(400).json({
        success: false,
        message: 'Le gel est autorisé uniquement pour les forfaits Trimestriel et Annuel'
      });
    }

    if (abonnement.statut === 'suspendu' && abonnement.gel_debut && abonnement.gel_fin) {
      return res.status(400).json({
        success: false,
        message: 'Cet abonnement est déjà en gel'
      });
    }

    const debutGel = new Date(date_debut_gel);
    const finGel = new Date(date_fin_gel);
    if (finGel <= debutGel) {
      return res.status(400).json({
        success: false,
        message: 'La date de fin du gel doit être après la date de début'
      });
    }

    const joursGel = Math.ceil((finGel - debutGel) / (1000 * 60 * 60 * 24));
    const dateFinActuelle = new Date(abonnement.date_fin);
    dateFinActuelle.setDate(dateFinActuelle.getDate() + joursGel);
    const nouvelleDateFin = formatDate(dateFinActuelle);

    await pool.execute(
      `UPDATE abonnements 
       SET gel_debut = ?, gel_fin = ?, date_fin = ?, statut = 'suspendu'
       WHERE id = ?`,
      [date_debut_gel, date_fin_gel, nouvelleDateFin, id]
    );

    res.json({
      success: true,
      message: `Gel enregistré du ${date_debut_gel} au ${date_fin_gel}. La fin d'abonnement a été reportée de ${joursGel} jour(s).`,
      joursGel,
      nouvelleDateFin
    });
  } catch (error) {
    console.error('Erreur startGel:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Terminer le gel et reprendre l'abonnement
const endGel = async (req, res) => {
  try {
    const { id } = req.params;

    const [abonnements] = await pool.execute(
      'SELECT * FROM abonnements WHERE id = ?',
      [id]
    );

    if (abonnements.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Abonnement non trouvé'
      });
    }

    const abonnement = abonnements[0];
    if (abonnement.statut !== 'suspendu' || !abonnement.gel_debut || !abonnement.gel_fin) {
      return res.status(400).json({
        success: false,
        message: 'Cet abonnement n\'est pas en gel'
      });
    }

    await pool.execute(
      `UPDATE abonnements 
       SET gel_debut = NULL, gel_fin = NULL, statut = 'actif'
       WHERE id = ?`,
      [id]
    );

    res.json({
      success: true,
      message: 'Gel terminé, abonnement actif'
    });
  } catch (error) {
    console.error('Erreur endGel:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Supprimer définitivement un abonnement (admin)
const deleteAbonnement = async (req, res) => {
  try {
    const { id } = req.params;

    const [abonnements] = await pool.execute(
      'SELECT * FROM abonnements WHERE id = ?',
      [id]
    );

    if (abonnements.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Abonnement non trouvé'
      });
    }

    await pool.execute('DELETE FROM abonnements WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Abonnement supprimé. Le membre n\'a plus cet abonnement.'
    });
  } catch (error) {
    console.error('Erreur deleteAbonnement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Renouveler un abonnement
const renewAbonnement = async (req, res) => {
  try {
    const { id } = req.params;
    const { nouveau_type, nouveau_prix } = req.body;

    const [abonnements] = await pool.execute(
      'SELECT * FROM abonnements WHERE id = ?',
      [id]
    );

    if (abonnements.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Abonnement non trouvé'
      });
    }

    const abonnement = abonnements[0];

    if (abonnement.statut === 'a_renouveler' || abonnement.statut === 'expire') {
      return res.status(400).json({
        success: false,
        message: 'Un abonnement expiré doit être renouvelé via paiement, puis validé par un administrateur.'
      });
    }

    const nouvelleDateFin = calculateEndDate(abonnement.date_fin, nouveau_type);

    await pool.execute(
      `UPDATE abonnements 
      SET type = ?, prix = ?, date_fin = ?, statut = 'actif'
      WHERE id = ?`,
      [nouveau_type, nouveau_prix, nouvelleDateFin, id]
    );

    res.json({
      success: true,
      message: 'Abonnement renouvelé avec succès'
    });
  } catch (error) {
    console.error('Erreur renewAbonnement:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  getAllAbonnements,
  getAbonnementByUserId,
  createAbonnement,
  updateAbonnement,
  deleteAbonnement,
  startGel,
  endGel,
  renewAbonnement
};
