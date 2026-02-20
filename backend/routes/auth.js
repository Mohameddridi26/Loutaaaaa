const express = require('express');
const router = express.Router();
const { login, register, getMe } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');

// Login (public)
router.post('/login', login);

// Inscription membre (public) - crée un compte avec email/mot de passe
router.post('/register', register);

// Obtenir l'utilisateur actuel (protégé)
router.get('/me', authenticateToken, getMe);

module.exports = router;
