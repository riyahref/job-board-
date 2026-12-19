const express = require('express');
const router = express.Router();
const interviewController = require('../controllers/interviewController');
const { protect } = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const requireCompany = require('../middleware/requireCompany');
const validate = require('../middleware/validate');
const { scheduleSchema, updateSchema, cancelSchema } = require('../validators/interviewValidator');
const { longList } = require('../validators/listValidators');

const recruiter = [authorize('company', 'admin'), requireCompany];

router.use(protect);

router.get('/', validate.query(longList), interviewController.listInterviews);
router.post('/', recruiter, validate(scheduleSchema), interviewController.scheduleInterview);
router.patch('/:id', recruiter, validate(updateSchema), interviewController.updateInterview);
router.patch('/:id/cancel', recruiter, validate(cancelSchema), interviewController.cancelInterview);

module.exports = router;
