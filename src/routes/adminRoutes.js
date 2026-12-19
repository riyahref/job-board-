const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const { protect } = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const validate = require('../middleware/validate');
const lists = require('../validators/listValidators');
const { userStatus, decision, moderation } = require('../validators/adminValidator');

router.use(protect, authorize('admin'));

router.get('/overview', adminController.getOverview);
router.get('/users', validate.query(lists.adminUsers), adminController.listUsers);
router.patch('/users/:id/status', validate(userStatus), adminController.updateUserStatus);
router.get('/companies', validate.query(lists.adminCompanies), adminController.listCompaniesForAdmin);
router.patch('/companies/:id/reject', validate(decision), adminController.rejectCompany);
router.get('/jobs', validate.query(lists.adminJobs), adminController.listJobsForAdmin);
router.patch('/jobs/:id/moderate', validate(moderation), adminController.moderateJob);
router.get('/audit-events', validate.query(lists.plain), adminController.listAuditEvents);

module.exports = router;
