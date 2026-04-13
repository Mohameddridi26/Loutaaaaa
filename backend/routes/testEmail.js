const express = require('express');

const router = express.Router();
const { sendEmail } = require('../services/emailService');

router.get('/test-email', async (req, res) => {
  try {
    const to = String(req.query.to || process.env.SMTP_USER || '').trim();

    if (!to) {
      return res.status(400).json({
        success: false,
        message: 'Ajoutez ?to=email@example.com ou configurez SMTP_USER dans .env',
      });
    }

    const html = `
      <p>Bonjour,</p>
      <p>Ceci est un email de test FitZone pour valider la configuration SMTP Gmail.</p>
      <p>Si vous recevez cet email, la configuration est correcte.</p>
    `;

    const result = await sendEmail(to, 'Test email FitZone', html);

    if (!result.ok) {
      return res.status(500).json({
        success: false,
        message: 'Envoi email échoué',
        error: result.error,
      });
    }

    return res.json({
      success: true,
      message: 'Email de test envoyé avec succès',
      to,
      messageId: result.messageId || null,
    });
  } catch (error) {
    console.error('Erreur route /api/test-email:', error);
    return res.status(500).json({
      success: false,
      message: 'Erreur serveur',
      error: error.message,
    });
  }
});

module.exports = router;
