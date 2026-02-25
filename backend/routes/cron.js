const express = require('express');
const router = express.Router();
const { sendScheduledReminders, processEmailQueue } = require('../utils/email');

const CRON_SECRET = process.env.CRON_SECRET;

const cronMiddleware = (req, res, next) => {
  const secret = req.headers['x-cron-secret'] || (req.headers.authorization && req.headers.authorization.replace('Bearer ', ''));
  if (!CRON_SECRET || secret !== CRON_SECRET) {
    return res.status(401).json({ success: false, message: 'Non autorisé' });
  }
  next();
};

router.use(cronMiddleware);

// Envoyer les rappels (fin abonnement J+3, séance demain)
router.post('/send-reminders', async (req, res) => {
  try {
    const results = await sendScheduledReminders();
    res.json({ success: true, ...results });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Traiter la file d'emails en attente
router.post('/process-email-queue', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit, 10) || 20;
    const processed = await processEmailQueue(limit);
    res.json({ success: true, processed });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

module.exports = router;
