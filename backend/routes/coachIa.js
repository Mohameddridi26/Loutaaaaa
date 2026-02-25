const express = require('express');
const router = express.Router();
const { checkEligibility, genererProgramme, chat } = require('../controllers/coachIaController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);
router.use(requireRole('membre'));

router.get('/eligibilite', checkEligibility);
router.post('/generer', genererProgramme);
router.post('/chat', chat);

module.exports = router;
