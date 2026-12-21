const express = require('express');
const router = express.Router();

const jobController = require('../controllers/jobController');
const searchController = require('../controllers/searchController');
const {protect} = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const requireCompany = require('../middleware/requireCompany');
const { jobList, longList } = require('../validators/listValidators');
const {
    createJobSchema,
    updateJobSchema,
} = require('../validators/jobValidator');
const { cache } = require('../middleware/cache');

//public routes
router.get('/', cache(120), validate.query(jobList), jobController.getAllJobs);
router.get('/smart-search', searchController.smartJobSearch); // must stay above /:id
router.get('/:id', cache(300), jobController.getJob);
router.get('/company/:companyId', cache(600), validate.query(longList), jobController.getCompanyJobs);

//protected routes
router.use(protect);

router.get('/my/posted', authorize('company', 'admin'), validate.query(longList), jobController.getMyJobs);

router.post('/', 
    authorize('company'),
    validate(createJobSchema), 
    jobController.createJob
);

router.patch('/:id',
  authorize('company', 'admin'),
  requireCompany,
  validate(updateJobSchema),
  jobController.updateJob
);

router.delete('/:id',
  authorize('company', 'admin'),
  requireCompany,
  jobController.deleteJob
);

module.exports = router;
