const express = require('express');
const router = express.Router();
const { getAllAbonnements, getAbonnementByUserId, createAbonnement, updateAbonnement, renewAbonnement } = require('../controllers/abonnementsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);

// Obtenir tous les abonnements (admin)
router.get('/', requireRole('admin'), getAllAbonnements);

// Obtenir l'abonnement d'un membre
router.get('/user/:userId', getAbonnementByUserId);

// Créer un abonnement (admin ou membre pour soi-même après inscription)
router.post('/', requireRole('admin', 'membre'), createAbonnement);

// Mettre à jour un abonnement (statut)
router.put('/:id', requireRole('admin'), updateAbonnement);

// Renouveler un abonnement
router.put('/:id/renew', renewAbonnement);

module.exports = router;
