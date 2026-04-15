const pool = require('../config/database');
const bcrypt = require('bcrypt');
const { generateId } = require('../utils/helpers');

const CIN_POLICY_REGEX = /^(044|099|144|188)\d{5}$/;
const TELEPHONE_POLICY_REGEX = /^[9524]\d{7}$/;
const normalizeCin = (cin) => String(cin ?? '').replace(/\D/g, '');
const normalizeTelephone = (telephone) => {
  let digits = String(telephone ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('216')) {
    digits = digits.slice(3);
  }
  return digits;
};

const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase();

const buildDuplicateMessage = (field) => {
  if (field === 'email') return 'Cet email est déjà utilisé';
  if (field === 'telephone') return 'Ce numéro de téléphone est déjà utilisé';
  if (field === 'cin') return 'Ce CIN est déjà utilisé';
  return 'Une donnée est déjà utilisée';
};

const findDuplicateUser = async ({ email, telephone, cin }, excludeUserId = null) => {
  const clauses = [];
  const params = [];

  if (email) {
    clauses.push('LOWER(email) = ?');
    params.push(normalizeEmail(email));
  }
  if (telephone) {
    clauses.push('telephone = ?');
    params.push(telephone);
  }
  if (cin) {
    clauses.push('cin = ?');
    params.push(cin);
  }

  if (clauses.length === 0) return null;

  let query = `SELECT id, email, telephone, cin FROM users WHERE (${clauses.join(' OR ')})`;
  if (excludeUserId) {
    query += ' AND id != ?';
    params.push(excludeUserId);
  }
  query += ' LIMIT 1';

  const [rows] = await pool.execute(query, params);
  if (rows.length === 0) return null;

  const row = rows[0];
  if (email && normalizeEmail(row.email) === normalizeEmail(email)) return 'email';
  if (telephone && String(row.telephone ?? '') === String(telephone)) return 'telephone';
  if (cin && String(row.cin ?? '') === String(cin)) return 'cin';
  return 'email';
};

// Statistiques publiques pour la page d'accueil
const getPublicStats = async (req, res) => {
  try {
    const [[activeMembersRow]] = await pool.execute(
      `SELECT COUNT(DISTINCT user_id) AS total
       FROM abonnements
       WHERE statut = 'actif' AND date_fin >= CURDATE()`
    );

    const [[coachesRow]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM users
       WHERE role = 'coach'`
    );

    const [[weeklyCoursesRow]] = await pool.execute(
      `SELECT COUNT(*) AS total
       FROM seances
       WHERE date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 6 DAY)`
    );

    res.json({
      success: true,
      stats: {
        membresActifs: Number(activeMembersRow?.total ?? 0),
        coachesExperts: Number(coachesRow?.total ?? 0),
        coursSemaine: Number(weeklyCoursesRow?.total ?? 0),
      },
    });
  } catch (error) {
    console.error('Erreur getPublicStats:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
};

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
    const { nom, prenom, telephone, cin, profile_photo_path } = req.body;
    const normalizedCin = normalizeCin(cin);
    const normalizedTelephone = normalizeTelephone(telephone);
    const hasProfilePhotoPath = Object.prototype.hasOwnProperty.call(req.body, 'profile_photo_path');

    if (!CIN_POLICY_REGEX.test(normalizedCin)) {
      return res.status(400).json({
        success: false,
        message: 'CIN invalide: 8 chiffres obligatoires, commençant par 099, 188, 144 ou 044'
      });
    }

    if (!TELEPHONE_POLICY_REGEX.test(normalizedTelephone)) {
      return res.status(400).json({
        success: false,
        message: 'Téléphone invalide: 8 chiffres obligatoires, commençant par 9, 5, 2 ou 4'
      });
    }

    // Vérifier que l'utilisateur existe
    const [users] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
    if (users.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Utilisateur non trouvé'
      });
    }

    const duplicateField = await findDuplicateUser({ telephone: normalizedTelephone, cin: normalizedCin }, id);
    if (duplicateField) {
      return res.status(400).json({
        success: false,
        message: buildDuplicateMessage(duplicateField)
      });
    }

    // Mettre à jour les champs de base
    await pool.execute(
      'UPDATE users SET nom = ?, prenom = ?, telephone = ?, cin = ? WHERE id = ?',
      [nom, prenom, normalizedTelephone, normalizedCin, id]
    );

    // Si profile_photo_path est fourni (même null), tenter de le mettre à jour (colonne optionnelle)
    if (hasProfilePhotoPath) {
      try {
        await pool.execute(
          'UPDATE users SET profile_photo_path = ? WHERE id = ?',
          [profile_photo_path || null, id]
        );
      } catch (err) {
        // Colonne n'existe pas encore, continuer sans erreur
        console.warn('Colonne profile_photo_path n\'existe pas yet');
      }
    }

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
  getPublicStats,
  getAllUsers,
  getUserById,
  updateUser,
  deleteUser,
  getMyBadgePayload,
};
