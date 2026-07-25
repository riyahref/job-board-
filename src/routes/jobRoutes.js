const express = require('express');
const router = express.Router();

const jobController = require('../controllers/jobController');
const {protect} = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const {
    createJobSchema,
    updateJobSchema,
} = require('../validators/jobValidator');
const { cache } = require('../middleware/cache');

//public routes
router.get('/',  cache(120), jobController.getAllJobs);
router.get('/:id', cache(300), jobController.getJob);
router.get('/company/:companyId', cache(600), jobController.getCompanyJobs);

//protected routes
router.use(protect);

router.get('/my/posted', jobController.getMyJobs);

router.post('/', 
    authorize('company', 'admin'), 
    validate(createJobSchema), 
    jobController.createJob
);

router.patch('/:id',
  authorize('company', 'admin'),
  validate(updateJobSchema),
  jobController.updateJob
);

router.delete('/:id',
  authorize('company', 'admin'),
  jobController.deleteJob
);

module.exports = router;