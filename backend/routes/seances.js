const express = require('express');
const router = express.Router();
const { getAllSeances, createSeance, completeSeance, updateSeance, deleteSeance } = require('../controllers/seancesController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Obtenir toutes les sÃ©ances (public pour le calendrier)
router.get('/', getAllSeances);

// Routes protÃ©gÃ©es
router.use(authenticateToken);

// CrÃ©er une sÃ©ance (admin)
router.post('/', requireRole('admin'), createSeance);

// Marquer une sÃ©ance comme complÃ©tÃ©e (admin) — avant PUT /:id pour que /:id/complete soit bien pris
router.put('/:id/complete', requireRole('admin'), completeSeance);

// Modifier une séance (admin)
router.put('/:id', requireRole('admin'), updateSeance);

// Supprimer une séance (admin)
router.delete('/:id', requireRole('admin'), deleteSeance);

module.exports = router;
