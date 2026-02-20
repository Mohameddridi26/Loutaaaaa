const pool = require('../config/database');
const bcrypt = require('bcrypt');
const { generateToken } = require('../middleware/auth');
const { generateId } = require('../utils/helpers');

// Login
const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Email et mot de passe requis'
      });
    }

    // Chercher l'utilisateur
    const [users] = await pool.execute(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }

    const user = users[0];
    const storedPassword = user.password;
    if (!storedPassword || typeof storedPassword !== 'string') {
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }

    // Vérifier le mot de passe (bcrypt peut lever si le hash est invalide)
    let isValidPassword = false;
    try {
      isValidPassword = await bcrypt.compare(String(password), storedPassword);
    } catch (err) {
      console.error('Erreur bcrypt compare:', err.message);
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }
    if (!isValidPassword) {
      return res.status(401).json({
        success: false,
        message: 'Email ou mot de passe incorrect'
      });
    }

    // Générer le token
    const token = generateToken({
      id: user.id,
      email: user.email,
      role: user.role
    });

    // Réponse utilisateur sans mot de passe, champs JSON-sérialisables uniquement
    const userWithoutPassword = {
      id: user.id,
      nom: user.nom,
      prenom: user.prenom,
      email: user.email,
      role: user.role,
      telephone: user.telephone ?? null,
      cin: user.cin ?? null,
      statut_membre: user.statut_membre ?? null,
      numero_membre: user.numero_membre ?? null,
      created_at: user.created_at ? String(user.created_at) : null,
      updated_at: user.updated_at ? String(user.updated_at) : null
    };

    res.json({
      success: true,
      message: 'Connexion réussie',
      token,
      user: userWithoutPassword
    });
  } catch (error) {
    console.error('Erreur login:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur lors de la connexion',
      error: error.message
    });
  }
};

// Inscription (créer un compte membre) - public
const register = async (req, res) => {
  try {
    const { nom, prenom, email, password, telephone, cin } = req.body;

    if (!nom || !prenom || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Nom, prénom, email et mot de passe requis'
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Le mot de passe doit contenir au moins 6 caractères'
      });
    }

    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cet email est déjà utilisé'
      });
    }

    const userId = generateId('user');
    const hashedPassword = await bcrypt.hash(String(password), 10);

    await pool.execute(
      `INSERT INTO users (id, nom, prenom, email, password, role, telephone, cin, statut_membre)
       VALUES (?, ?, ?, ?, ?, 'membre', ?, ?, 'EN_ATTENTE')`,
      [userId, nom, prenom, email, hashedPassword, telephone || null, cin || null]
    );

    const token = generateToken({
      id: userId,
      email,
      role: 'membre'
    });

    res.status(201).json({
      success: true,
      message: 'Compte créé avec succès',
      token,
      user: {
        id: userId,
        nom,
        prenom,
        email,
        role: 'membre',
        statut_membre: 'EN_ATTENTE',
        numero_membre: null,
        telephone: telephone || null,
        cin: cin || null
      }
    });
  } catch (error) {
    console.error('Erreur register:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

// Obtenir l'utilisateur actuel
const getMe = async (req, res) => {
  try {
    const [users] = await pool.execute(
      'SELECT id, nom, prenom, email, role, telephone, cin, statut_membre, numero_membre, created_at FROM users WHERE id = ?',
      [req.user.id]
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
    console.error('Erreur getMe:', error);
    res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message
    });
  }
};

module.exports = {
  login,
  register,
  getMe
};
