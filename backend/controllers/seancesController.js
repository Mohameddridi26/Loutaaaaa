const pool = require('../config/database');
const { generateId, formatDate, formatTime, isPastDate, timeOverlaps } = require('../utils/helpers');
const { cleanupPastSeances } = require('../services/seanceCleanupService');
const { sendCoachSeanceAssigned } = require('../utils/email');

// Obtenir toutes les séances
const getAllSeances = async (req, res) => {
  try {
    try {
      await cleanupPastSeances();
    } catch (cleanupError) {
      console.error('Erreur cleanupPastSeances (getAllSeances):', cleanupError.message);
    }

    const { date, coach_id } = req.query;

    let query = `
      SELECT s.*,
        (SELECT COUNT(*) FROM reservations r WHERE r.seance_id = s.id) AS inscrits,
        CONCAT(u.prenom, ' ', u.nom) as coach_nom,
        u.email as coach_email
      FROM seances s
      JOIN coaches c ON s.coach_id = c.id
      JOIN users u ON c.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (date) {
      query += ' AND s.date = ?';
      params.push(date);
    }

    if (coach_id) {
      query += ' AND s.coach_id = ?';
      params.push(coach_id);
    }

    query += ' ORDER BY s.date ASC, s.heure_debut ASC';

    const [seances] = await pool.execute(query, params);

    res.json({
      success: true,
      seances
    });
  } catch (error) {
    console.error('Erreur getAllSeances:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Créer une séance (admin)
const createSeance = async (req, res) => {
  try {
    const { activite, coach_id, salle, date, heure_debut, heure_fin, capacite_max } = req.body;
    const normalizedDate = formatDate(date);
    const normalizedHeureDebut = formatTime(heure_debut);
    const normalizedHeureFin = formatTime(heure_fin);

    // Vérifier que la date n'est pas dans le passé
    if (isPastDate(date)) {
      return res.status(400).json({
        success: false,
        message: 'Impossible de créer une séance dans le passé'
      });
    }

    // Vérifier les conflits de coach
    const [existingSeances] = await pool.execute(
      `SELECT * FROM seances 
      WHERE coach_id = ? AND date = ?`,
      [coach_id, date]
    );

    for (const seance of existingSeances) {
      if (timeOverlaps(heure_debut, heure_fin, seance.heure_debut, seance.heure_fin)) {
        return res.status(400).json({
          success: false,
          message: `Conflit : Le coach est déjà assigné à une séance de ${seance.heure_debut} à ${seance.heure_fin}` 
        });
      }
    }

    const id = generateId('s');
    await pool.execute(
      `INSERT INTO seances (
        id, activite, coach_id, salle, date, heure_debut, heure_fin, capacite_max
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, activite, coach_id, salle, normalizedDate, normalizedHeureDebut, normalizedHeureFin, capacite_max || 20]
    );

    // Notification coach (best effort): la création de séance ne doit pas échouer si l'email échoue.
    try {
      const [coachRows] = await pool.execute(
        `SELECT u.email, u.prenom
         FROM coaches c
         JOIN users u ON c.user_id = u.id
         WHERE c.id = ?
         LIMIT 1`,
        [coach_id]
      );

      const coach = coachRows[0];
      if (coach && coach.email) {
        await sendCoachSeanceAssigned(
          coach.email,
          coach.prenom || null,
          activite || null,
          normalizedDate,
          normalizedHeureDebut,
          normalizedHeureFin,
          salle || null
        );
      }
    } catch (emailError) {
      console.error('Erreur notification email coach (createSeance):', emailError.message);
    }

    res.status(201).json({
      success: true,
      message: 'Séance créée avec succès',
      seance: { id }
    });
  } catch (error) {
    console.error('Erreur createSeance:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Marquer une séance comme complétée (admin)
const completeSeance = async (req, res) => {
  try {
    const { id } = req.params;

    await pool.execute(
      'UPDATE seances SET completee = TRUE WHERE id = ?',
      [id]
    );

    res.json({
      success: true,
      message: 'Séance marquée comme complétée'
    });
  } catch (error) {
    console.error('Erreur completeSeance:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Modifier une séance (admin)
const updateSeance = async (req, res) => {
  try {
    const { id } = req.params;
    const { activite, coach_id, salle, date, heure_debut, heure_fin, capacite_max } = req.body;

    const [existing] = await pool.execute('SELECT * FROM seances WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Séance non trouvée'
      });
    }

    if (date && isPastDate(date)) {
      return res.status(400).json({
        success: false,
        message: 'Impossible de modifier la séance avec une date dans le passé'
      });
    }

    const seance = existing[0];
    const [existingSeances] = await pool.execute(
      `SELECT * FROM seances WHERE coach_id = ? AND date = ? AND id != ?`,
      [coach_id ?? seance.coach_id, date ?? seance.date, id]
    );
    const hDebut = heure_debut ?? seance.heure_debut;
    const hFin = heure_fin ?? seance.heure_fin;
    for (const s of existingSeances) {
      if (timeOverlaps(hDebut, hFin, s.heure_debut, s.heure_fin)) {
        return res.status(400).json({
          success: false,
          message: `Conflit : Le coach est déjà assigné à une séance de ${s.heure_debut} à ${s.heure_fin}`
        });
      }
    }

    await pool.execute(
      `UPDATE seances SET
        activite = COALESCE(?, activite),
        coach_id = COALESCE(?, coach_id),
        salle = COALESCE(?, salle),
        date = COALESCE(?, date),
        heure_debut = COALESCE(?, heure_debut),
        heure_fin = COALESCE(?, heure_fin),
        capacite_max = COALESCE(?, capacite_max)
      WHERE id = ?`,
      [
        activite ?? null,
        coach_id ?? null,
        salle ?? null,
        date ? formatDate(date) : null,
        heure_debut ? formatTime(heure_debut) : null,
        heure_fin ? formatTime(heure_fin) : null,
        capacite_max ?? null,
        id
      ]
    );

    res.json({
      success: true,
      message: 'Séance modifiée avec succès'
    });
  } catch (error) {
    console.error('Erreur updateSeance:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Supprimer une séance (admin) — supprime d'abord les réservations associées
const deleteSeance = async (req, res) => {
  try {
    const { id } = req.params;

    const [existing] = await pool.execute('SELECT * FROM seances WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Séance non trouvée'
      });
    }

    await pool.execute('DELETE FROM reservations WHERE seance_id = ?', [id]);
    await pool.execute('DELETE FROM seances WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Séance supprimée avec succès'
    });
  } catch (error) {
    console.error('Erreur deleteSeance:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  getAllSeances,
  createSeance,
  completeSeance,
  updateSeance,
  deleteSeance
};
