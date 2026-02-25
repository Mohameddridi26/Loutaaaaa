const pool = require('../config/database');
const bcrypt = require('bcrypt');
const { generateId } = require('../utils/helpers');

// Obtenir tous les utilisateurs (admin seulement)
const getAllUsers = async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, nom, prenom, email, role, telephone, cin, created_at FROM users ORDER BY created_at DESC'
    );

    res.json({
      success: true,
      users
    });
  } catch (error) {
    console.error('Erreur getAllUsers:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Payload pour le badge QR (membre uniquement) — utilisé par l'app pour afficher le QR
const getMyBadgePayload = async (req, res) => {
  try {
    const userId = req.user.id;
    const [users] = await pool.execute(
      'SELECT id, nom, prenom, numero_membre, statut_membre FROM users WHERE id = ? AND role = ?',
      [userId, 'membre']
    );
    if (users.length === 0) {
      return res.status(403).json({
        success: false,
        message: 'Réservé aux membres',
      });
    }
    const u = users[0];
    if (u.statut_membre !== 'ACTIF') {
      return res.status(403).json({
        success: false,
        message: 'Compte membre non actif',
      });
    }
    res.json({
      success: true,
      payload: {
        userId: u.id,
        numeroMembre: u.numero_membre || '',
        nom: u.nom || '',
        prenom: u.prenom || '',
      },
    });
  } catch (error) {
    console.error('Erreur getMyBadgePayload:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

// Obtenir un utilisateur par ID
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const [users] = await pool.execute(
      'SELECT id, nom, prenom, email, role, telephone, cin, created_at FROM users WHERE id = ?',
      [id]
    );

    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    res.json({
      success: true,
      user: users[0]
    });
  } catch (error) {
    console.error('Erreur getUserById:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Mettre à jour un utilisateur
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const { nom, prenom, telephone, cin } = req.body;

    // Vérifier que l'utilisateur existe
    const [users] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    // Mettre à jour
    await pool.execute(
      'UPDATE users SET nom = ?, prenom = ?, telephone = ?, cin = ? WHERE id = ?',
      [nom, prenom, telephone, cin, id]
    );

    res.json({
      success: true,
      message: 'Utilisateur mis à jour avec succès'
    });
  } catch (error) {
    console.error('Erreur updateUser:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Supprimer un utilisateur (admin seulement)
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    // Vérifier que l'utilisateur existe
    const [users] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    const user = users[0];

    // Si c'est un coach : supprimer d'abord ses séances (sinon FK seances.coach_id bloque la suppression)
    if (user.role === 'coach') {
      const [coaches] = await pool.execute('SELECT id FROM coaches WHERE user_id = ?', [id]);
      if (coaches.length > 0) {
        const coachId = coaches[0].id;
        // Les réservations sont supprimées en CASCADE quand on supprime la séance
        await pool.execute('DELETE FROM seances WHERE coach_id = ?', [coachId]);
      }
    }

    // Puis supprimer l'utilisateur (CASCADE supprimera coach, coach_specialites, coach_salles, etc.)
    await pool.execute('DELETE FROM users WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Utilisateur supprimé avec succès'
    });
  } catch (error) {
    console.error('Erreur deleteUser:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  getMyBadgePayload,
};
