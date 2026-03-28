const express = require('express');
const router = express.Router();
const { login, register, getMe, forgotPassword, resendResetCode, verifyResetCode, resetPassword } = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');

// Login (public)
router.post('/login', login);

// Inscription membre (public) - crée un compte avec email/mot de passe
router.post('/register', register);

// 🆕 Forgot password - demander un code (public)
router.post('/forgot-password', forgotPassword);

// 🆕 Resend reset code (public)
router.post('/resend-reset-code', resendResetCode);

// 🆕 Verify reset code (public)
router.post('/verify-reset-code', verifyResetCode);

// 🆕 Reset password - réinitialiser avec le code (public)
router.post('/reset-password', resetPassword);

// Obtenir l'utilisateur actuel (protégé)
router.get('/me', authenticateToken, getMe);

module.exports = router;
