const express = require('express');
const router = express.Router();
const { createPaiement, validerCarte } = require('../controllers/paiementsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Validation carte sans auth (pour la page d'inscription publique)
router.post('/valider-carte', validerCarte);

router.use(authenticateToken);
router.use(requireRole('membre'));

router.post('/', createPaiement);

module.exports = router;
