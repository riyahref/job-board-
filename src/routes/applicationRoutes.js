const express = require('express');
const router = express.Router();

const applicationController = require('../controllers/applicationController');
const {protect} = require('../middleware/auth');
const authorize             = require('../middleware/authorize');
const validate              = require('../middleware/validate');
const upload                 = require('../middleware/upload');  
const {
  createApplicationSchema,
  updateStatusSchema,
} = require('../validators/applicationValidator');


// All application routes require authentication
router.use(protect);

// ─── Candidate routes ──────────────────────────────────────
router.get('/my',
  authorize('candidate'),
  applicationController.getMyApplications
);

router.post('/job/:id',
  authorize('candidate'),
  upload.single('resume'),
  applicationController.applyToJob
);

router.delete('/:id/withdraw',
  authorize('candidate'),
  applicationController.withdrawApplication
);

// ─── Company routes ────────────────────────────────────────
router.get('/company',
  authorize('company', 'admin'),
  applicationController.getCompanyApplications
);

router.get('/job/:jobId',
  authorize('company', 'admin'),
  applicationController.getJobApplications
);

router.patch('/:id/status',
  authorize('company', 'admin'),
  validate(updateStatusSchema),
  applicationController.updateApplicationStatus
);

// ─── Shared routes ─────────────────────────────────────────
router.get('/:id',
  applicationController.getApplication
);



module.exports = router;