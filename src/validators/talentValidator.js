const Joi = require('joi');

exports.talentSearchSchema = Joi.object({
  query: Joi.string().trim().max(300).allow('').default(''),
  jobId: Joi.string().hex().length(24),
  scope: Joi.string().valid('all', 'applicants', 'discoverable').default('all'),
  demonstratedOnly: Joi.boolean().default(false),
  page: Joi.number().integer().min(1).max(100).default(1),
  limit: Joi.number().integer().min(1).max(25).default(10),
}).custom((value, helpers) =>
  value.query || value.jobId ? value : helpers.message('Enter a search or choose a job.')
);
