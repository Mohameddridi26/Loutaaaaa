const express = require('express');
const router = express.Router();
const { getPublicStats, getAllUsers, getUserById, updateUser, deleteUser, getMyBadgePayload } = require('../controllers/usersController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Statistiques publiques pour la page d'accueil
router.get('/public-stats', getPublicStats);

// Toutes les routes nécessitent une authentification
router.use(authenticateToken);

// Obtenir tous les utilisateurs (admin seulement)
router.get('/', requireRole('admin'), getAllUsers);

// Payload badge QR (membre uniquement) — doit être avant /:id
router.get('/me/badge-payload', requireRole('membre'), getMyBadgePayload);

// Obtenir un utilisateur par ID
router.get('/:id', getUserById);

// Mettre Ã  jour un utilisateur
router.put('/:id', updateUser);

// Supprimer un utilisateur (admin seulement)
router.delete('/:id', requireRole('admin'), deleteUser);

module.exports = router;
