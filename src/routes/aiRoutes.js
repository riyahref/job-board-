const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protect } = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const requireCompany = require('../middleware/requireCompany');
const upload = require('../middleware/upload');
const { atsLimiter, atsAdviceLimiter } = require('../middleware/rateLimiter');
const atsController = require('../controllers/atsController');

router.use(protect);

router.post('/resumes/:resumeId/process', authorize('candidate'), aiController.processResume);
router.get('/resumes/:resumeId/status', authorize('candidate'), aiController.getResumeStatus);
router.get('/resumes/:resumeId/analysis', authorize('candidate'), aiController.getResumeAnalysis);

router.post('/jobs/:jobId/analyze', authorize('company', 'admin'), requireCompany, aiController.analyzeJob);
router.get('/jobs/:jobId/analysis', aiController.getJobAnalysis);

router.get('/processing/:jobRecordId', aiController.getProcessingJob);
router.get('/recommended-jobs', authorize('candidate'), aiController.getRecommendedJobs);
router.get('/roles', authorize('candidate'), aiController.listRoles);
router.get('/career-gap', authorize('candidate'), aiController.getCareerGap);
router.post('/career-advice', authorize('candidate'), aiController.requestCareerAdvice);

router.post('/ats', authorize('candidate'), atsLimiter, upload.single('resume'), atsController.checkResume);
router.post('/ats/advice', authorize('candidate'), atsAdviceLimiter, upload.single('resume'), atsController.adviseResume);

router.post('/matches', authorize('candidate', 'company', 'admin'), requireCompany, aiController.requestMatch);
router.post('/matches/:matchId/explanation', authorize('candidate'), aiController.explainMatch);
router.get('/matches/:matchId', aiController.getMatchById);
router.get('/applications/:applicationId/match', requireCompany, aiController.getApplicationMatch);

module.exports = router;
