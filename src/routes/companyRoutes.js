const express    = require('express');
const router     = express.Router();

const companyController = require('../controllers/companyController');
const { protect }       = require('../middleware/auth');
const authorize         = require('../middleware/authorize');
const validate          = require('../middleware/validate');
const {
  createCompanySchema,
  updateCompanySchema,
} = require('../validators/companyValidator');
const { plain } = require('../validators/listValidators');
const { decision } = require('../validators/adminValidator');

// ─── Public routes ─────────────────────────────────────────
router.get('/',    validate.query(plain), companyController.getAllCompanies);
router.get('/:id', companyController.getCompany);

// ─── Protected routes (must be logged in) ─────────────────
router.use(protect);  // all routes below require login

router.get('/me/profile', authorize('company', 'admin'), companyController.getMyCompany);

router.post('/',
  authorize('company'),           // only company role
  validate(createCompanySchema),  // validate input
  companyController.createCompany
);

router.patch('/:id/verify',
  authorize('admin'),
  validate(decision),
  companyController.verifyCompany
);

router.patch('/:id',
  authorize('company', 'admin'),  // company or admin
  validate(updateCompanySchema),
  companyController.updateCompany
);

router.delete('/:id',
  authorize('admin', 'company'),  // admin or company
  companyController.deleteCompany
);

module.exports = router;
