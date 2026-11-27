const express = require('express');
const router = express.Router();
const { authenticate } = require('../middleware/auth');
const aiController = require('../controllers/aiController');

router.post('/test', authenticate, aiController.testConnection);

module.exports = router;
