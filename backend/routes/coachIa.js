const express = require('express');
const router = express.Router();
const { checkEligibility, genererProgramme, getChatHistory, chat } = require('../controllers/coachIaController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);
router.use(requireRole('membre'));

router.get('/eligibilite', checkEligibility);
// Historique des conversations Coach IA
router.get('/history', getChatHistory);
router.post('/generer', genererProgramme);
router.post('/chat', chat);

module.exports = router;
