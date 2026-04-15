const express = require('express');
const router = express.Router();
const { getPublicSiteSettings, updateSiteSettings } = require('../controllers/siteSettingsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.get('/public', getPublicSiteSettings);
router.put('/', authenticateToken, requireRole('admin'), updateSiteSettings);

module.exports = router;
