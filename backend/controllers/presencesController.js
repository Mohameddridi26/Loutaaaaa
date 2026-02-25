const pool = require('../config/database');
const { generateId, formatDate } = require('../utils/helpers');

// Enregistrer un passage (scan badge) — admin ou coach
const createPresence = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'userId requis',
      });
    }

    const [users] = await pool.execute(
      'SELECT id, nom, prenom, numero_membre, statut_membre FROM users WHERE id = ? AND role = ?',
      [userId, 'membre']
    );
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Membre non trouvé',
      });
    }

    const membre = users[0];
    if (membre.statut_membre !== 'ACTIF') {
      return res.status(400).json({
        success: false,
        message: 'Ce membre n\'est pas actif. Passage non enregistré.',
      });
    }

    const id = generateId('pr');
    const scannedBy = req.user.id;

    await pool.execute(
      'INSERT INTO presences (id, user_id, scanned_at, scanned_by) VALUES (?, ?, NOW(), ?)',
      [id, userId, scannedBy]
    );

    res.status(201).json({
      success: true,
      message: 'Passage enregistré',
      presence: {
        id,
        userId,
        membreNom: `${membre.prenom || ''} ${membre.nom || ''}`.trim(),
        numeroMembre: membre.numero_membre,
        scannedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('Erreur createPresence:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

// Liste des passages (admin ou coach) — filtres optionnels
const getPresences = async (req, res) => {
  try {
    const { user_id, date, limit = 100 } = req.query;

    let query = `
      SELECT p.*,
        CONCAT(u.prenom, ' ', u.nom) as membre_nom,
        u.numero_membre,
        u.email as membre_email
      FROM presences p
      JOIN users u ON p.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (user_id) {
      query += ' AND p.user_id = ?';
      params.push(user_id);
    }
    if (date) {
      query += ' AND DATE(p.scanned_at) = ?';
      params.push(formatDate(new Date(date)));
    }

    query += ' ORDER BY p.scanned_at DESC LIMIT ?';
    params.push(Math.min(parseInt(limit, 10) || 100, 500));

    const [presences] = await pool.execute(query, params);

    res.json({
      success: true,
      presences,
    });
  } catch (error) {
    console.error('Erreur getPresences:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

module.exports = {
  createPresence,
  getPresences,
};
