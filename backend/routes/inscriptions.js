const express = require('express');
const router = express.Router();
const { getMyDocuments, getAllInscriptions, createInscription, createInscriptionAfterPayment, validateInscription, rejectInscription } = require('../controllers/inscriptionsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Créer une inscription (public)
router.post('/', createInscription);

// Workflow post-paiement Paymee (public) : création dossier + compte membre EN_ATTENTE
router.post('/create', createInscriptionAfterPayment);

router.use(authenticateToken);

// Documents du membre connecté (membre uniquement)
router.get('/my-documents', (req, res) => {
  if (req.user?.role !== 'membre') {
    return res.status(403).json({ success: false, message: 'Réservé aux membres' });
  }
  return getMyDocuments(req, res);
});

// Routes admin uniquement
router.use(requireRole('admin'));

// Obtenir toutes les inscriptions
router.get('/', getAllInscriptions);

// Valider une inscription
router.put('/:id/validate', validateInscription);

// Rejeter une inscription
router.put('/:id/reject', rejectInscription);

module.exports = router;
