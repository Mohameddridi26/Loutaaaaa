const express = require('express');
const router = express.Router();
const { getAllCoaches, createCoach, updateCoach, getDisponibilites } = require('../controllers/coachesController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Obtenir tous les coaches (public pour le calendrier)
router.get('/', getAllCoaches);

// Routes protÃ©gÃ©es
router.use(authenticateToken);

// Créer un coach (admin)
router.post('/', requireRole('admin'), createCoach);

// Mettre à jour un coach (admin)
router.put('/:id', requireRole('admin'), updateCoach);

// Obtenir les disponibilités d'un coach
router.get('/:coachId/disponibilites', getDisponibilites);

module.exports = router;
