const express = require('express');
const router = express.Router();
const reviewerController = require('../controllers/reviewerController');
const { authenticate } = require('../middleware/auth');
const { uploadPDF } = require('../middleware/upload');

router.post('/upload-reviewer', authenticate, uploadPDF(), reviewerController.uploadReviewer);
router.post('/from-text', authenticate, reviewerController.generateFromText);
router.post('/generate', authenticate, reviewerController.generateReviewer);
router.get('/', authenticate, reviewerController.getReviewers);
router.get('/:id', authenticate, reviewerController.getReviewer);
router.get('/:id/download', authenticate, reviewerController.downloadReviewerPDF);
router.post('/:id/regenerate', authenticate, reviewerController.regenerateReviewer);
router.delete('/:id', authenticate, reviewerController.deleteReviewer);
router.post('/formulas', authenticate, reviewerController.generateFormulaSheet);
router.post('/key-terms', authenticate, reviewerController.generateKeyTerms);

module.exports = router;
