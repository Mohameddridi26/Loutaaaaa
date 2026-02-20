const express = require('express');
const router = express.Router();
const { getAllReports, createReport, respondToReport, deleteReport } = require('../controllers/reportsController');
const { authenticateToken, requireRole } = require('../middleware/auth');

router.use(authenticateToken);

// Obtenir les reports (admin = tous, membre/coach = les siens)
router.get('/', getAllReports);

// CrÃ©er un report (membre ou coach)
router.post('/', createReport);

// RÃ©pondre Ã  un report (admin)
router.put('/:id/respond', requireRole('admin'), respondToReport);

// Supprimer un report (admin = tout, membre/coach = les siens)
router.delete('/:id', deleteReport);

module.exports = router;
