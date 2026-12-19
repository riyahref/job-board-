/** Query parameters of every list. Text is checked as text, so a repeated parameter is a 400, not a crash. */
const Joi = require('joi');
const { pageFields } = require('../utils/paging');

const text = (max = 100) => Joi.string().trim().max(max).allow('');
const oneOf = (...values) => Joi.string().valid(...values).allow('');
const JOB_STATUS = ['active', 'paused', 'closed', 'draft'];
const APPLICATION_STATUS = ['pending', 'reviewed', 'shortlisted', 'interview_scheduled', 'accepted', 'rejected', 'withdrawn'];
const bothWays = (fields) => fields.flatMap((f) => [f, `-${f}`]);

const list = (fields, page) => Joi.object({ ...pageFields(page), ...fields });

exports.jobList = list({
  search: text(200),
  city: text(),
  skills: text(500),
  jobType: oneOf('full-time', 'part-time', 'contract', 'internship', 'remote'),
  experienceLevel: oneOf('entry', 'mid', 'senior', 'lead', 'manager'),
  isRemote: oneOf('true', 'false'),
  minSalary: Joi.number().min(0).empty(''),
  maxSalary: Joi.number().min(0).empty(''),
  sort: Joi.string()
    .valid(...bothWays(['createdAt', 'applicationDeadline', 'title', 'salary.min', 'salary.max']))
    .empty('')
    .default('-createdAt'),
}, { limit: 10 });

exports.plain = list({});
exports.longList = list({}, { limit: 100, max: 100 });
exports.companyApplications = list(
  { status: oneOf(...APPLICATION_STATUS), jobId: Joi.string().hex().length(24).empty('') },
  { limit: 10 }
);
exports.adminUsers = list({
  role: oneOf('admin', 'company', 'candidate'), isActive: oneOf('true', 'false'), search: text(),
});
exports.adminCompanies = list({ verificationStatus: oneOf('pending', 'approved', 'rejected'), search: text() });
exports.adminJobs = list({ status: oneOf(...JOB_STATUS), search: text() });
