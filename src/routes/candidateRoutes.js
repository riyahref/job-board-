const express = require('express');
const router = express.Router();
const candidateController = require('../controllers/candidateController');
const { protect } = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const upload = require('../middleware/upload');
const validate = require('../middleware/validate');
const { updateProfileSchema } = require('../validators/candidateValidator');

router.use(protect, authorize('candidate'));

router.get('/profile', candidateController.getProfile);
router.patch('/profile', validate(updateProfileSchema), candidateController.updateProfile);
router.patch('/discoverability', candidateController.setDiscoverability);

router.get('/resumes', candidateController.listResumes);
router.post('/resumes', upload.single('resume'), candidateController.uploadResume);
router.patch('/resumes/:resumeId/default', candidateController.setDefaultResume);
router.delete('/resumes/:resumeId', candidateController.deleteResume);
router.get('/resumes/:resumeId/download', candidateController.getResumeDownloadUrl);

module.exports = router;
