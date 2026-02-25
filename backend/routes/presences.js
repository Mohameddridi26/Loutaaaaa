const express = require('express');
const router = express.Router();
const { createPresence, getPresences } = require('../controllers/presencesController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);

// Liste des passages (admin ou coach)
router.get('/', requireRole('admin', 'coach'), getPresences);

// Enregistrer un passage (scan) — admin ou coach
router.post('/', requireRole('admin', 'coach'), createPresence);

module.exports = router;
