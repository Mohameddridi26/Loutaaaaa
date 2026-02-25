const express = require('express');
const router = express.Router();
const { getAllAbonnements, getAbonnementByUserId, createAbonnement, updateAbonnement, deleteAbonnement, startGel, endGel, renewAbonnement } = require('../controllers/abonnementsController');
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

// Supprimer définitivement un abonnement
router.delete('/:id', requireRole('admin'), deleteAbonnement);

// Renouveler un abonnement
router.put('/:id/renew', requireRole('admin'), renewAbonnement);

// Mettre en gel (Trimestriel / Annuel uniquement)
router.put('/:id/gel', requireRole('admin'), startGel);
// Terminer le gel
router.put('/:id/gel/reprendre', requireRole('admin'), endGel);

module.exports = router;
