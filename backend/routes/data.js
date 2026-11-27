const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const dataController = require('../controllers/dataController');

router.get('/export', authenticate, dataController.exportData);
router.post('/reset-progress', authenticate, dataController.resetProgress);

module.exports = router;
