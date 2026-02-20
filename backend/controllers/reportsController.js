const pool = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');

// Obtenir les reports : admin = tous, membre/coach = uniquement les siens
const getAllReports = async (req, res) => {
  try {
    const { statut } = req.query;
    const isAdmin = req.user.role === 'admin';

    let query = `
      SELECT r.*,
        CONCAT(u.prenom, ' ', u.nom) as auteur_nom,
        u.email as auteur_email
      FROM reports r
      JOIN users u ON r.auteur_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (!isAdmin) {
      query += ' AND r.auteur_id = ?';
      params.push(req.user.id);
    }

    if (statut) {
      query += ' AND r.statut = ?';
      params.push(statut);
    }

    query += ' ORDER BY r.date_creation DESC';

    const [reports] = await pool.execute(query, params);

    res.json({
      success: true,
      reports
    });
  } catch (error) {
    console.error('Erreur getAllReports:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Créer un report
const createReport = async (req, res) => {
  try {
    const { type, titre, description } = req.body;
    const auteur_id = req.user.id;
    const auteur_role = req.user.role === 'membre' ? 'membre' : 'coach';

    const id = generateId('rep');
    await pool.execute(
      `INSERT INTO reports (
        id, auteur_id, auteur_role, type, titre, description, date_creation
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, auteur_id, auteur_role, type, titre, description, formatDate(new Date())]
    );

    res.status(201).json({
      success: true,
      message: 'Report créé avec succès',
      report: { id }
    });
  } catch (error) {
    console.error('Erreur createReport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Répondre à un report (admin)
const respondToReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { reponse_admin, statut } = req.body;

    await pool.execute(
      `UPDATE reports 
      SET reponse_admin = ?, statut = ?, date_reponse = ?
      WHERE id = ?`,
      [reponse_admin, statut, formatDate(new Date()), id]
    );

    res.json({
      success: true,
      message: 'Réponse envoyée avec succès'
    });
  } catch (error) {
    console.error('Erreur respondToReport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Supprimer un report : admin = n'importe lequel, membre/coach = uniquement les siens
const deleteReport = async (req, res) => {
  try {
    const { id } = req.params;
    const isAdmin = req.user.role === 'admin';

    let result;
    if (isAdmin) {
      [result] = await pool.execute('DELETE FROM reports WHERE id = ?', [id]);
    } else {
      [result] = await pool.execute(
        'DELETE FROM reports WHERE id = ? AND auteur_id = ?',
        [id, req.user.id]
      );
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Signalement introuvable ou non autorisé'
      });
    }

    res.json({
      success: true,
      message: 'Signalement supprimé'
    });
  } catch (error) {
    console.error('Erreur deleteReport:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  getAllReports,
  createReport,
  respondToReport,
  deleteReport
};
