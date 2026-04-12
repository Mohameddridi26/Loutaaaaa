const express = require('express');
const router = express.Router();
const { createPaiement, validerCarte, createPaymeePayment, handlePaymeeWebhook } = require('../controllers/paiementsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

// Validation carte sans auth (pour la page d'inscription publique)
router.post('/valider-carte', validerCarte);

// Paymee sandbox: route publique pour l'inscription (redirige vers payment_url)
router.post('/create-payment', createPaymeePayment);

// Paymee webhook: callback serveur à serveur (sans auth)
router.post('/paymee-webhook', handlePaymeeWebhook);
router.post('/webhook', handlePaymeeWebhook);

router.use(authenticateToken);
router.use(requireRole('membre'));

router.post('/', createPaiement);

module.exports = router;
