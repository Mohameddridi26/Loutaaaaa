const express = require('express');
const router = express.Router();
const { getDemandesInscription, acceptDemande, refuseDemande } = require('../controllers/demandesInscriptionController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);
router.use(requireRole('admin'));

router.get('/', getDemandesInscription);
router.post('/:userId/accept', acceptDemande);
router.post('/:userId/refuse', refuseDemande);

module.exports = router;
