const express = require('express');
const router = express.Router();

const applicationController = require('../controllers/applicationController');
const {protect} = require('../middleware/auth');
const authorize             = require('../middleware/authorize');
const validate              = require('../middleware/validate');
const upload                = require('../middleware/upload');
const requireCompany        = require('../middleware/requireCompany');
const lists                 = require('../validators/listValidators');
const { applySchema, noteSchema, updateStatusSchema } = require('../validators/applicationValidator');


// All application routes require authentication, and recruiters need a company
router.use(protect, requireCompany);

// ─── Candidate routes ──────────────────────────────────────
router.get('/my',
  authorize('candidate'),
  validate.query(lists.longList),
  applicationController.getMyApplications
);

router.post('/job/:id',
  authorize('candidate'),
  upload.single('resume'),
  validate(applySchema),
  applicationController.applyToJob
);

router.delete('/:id/withdraw',
  authorize('candidate'),
  applicationController.withdrawApplication
);

// ─── Company routes ────────────────────────────────────────
router.get('/company',
  authorize('company', 'admin'),
  validate.query(lists.companyApplications),
  applicationController.getCompanyApplications
);

router.get('/job/:jobId',
  authorize('company', 'admin'),
  validate.query(lists.longList),
  applicationController.getJobApplications
);

router.patch('/:id/status',
  authorize('company', 'admin'),
  validate(updateStatusSchema),
  applicationController.updateApplicationStatus
);

router.post('/:id/notes',
  authorize('company', 'admin'),
  validate(noteSchema),
  applicationController.addRecruiterNote
);

// ─── Shared routes ─────────────────────────────────────────
router.get('/:id/resume',
  applicationController.getApplicationResume
);

router.get('/:id',
  applicationController.getApplication
);



module.exports = router;
