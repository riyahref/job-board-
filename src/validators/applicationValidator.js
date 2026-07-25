const Joi = require('joi');

exports.createApplicationSchema = Joi.object({
  coverLetter: Joi.string().max(1000).trim().optional()
    .messages({
      'string.max': 'Cover letter cannot exceed 1000 characters',
    }),
  // resumeUrl comes from file upload (Phase 7)
  // for now we accept it as a string
  resumeUrl: Joi.string().uri().required()
    .messages({
      'any.required': 'Resume URL is required',
      'string.uri': 'Resume URL must be a valid URL',
    }),
});

exports.updateStatusSchema = Joi.object({
  status: Joi.string()
    .valid('pending', 'reviewed', 'accepted', 'rejected')
    .required()
    .messages({
      'any.required': 'Status is required',
      'any.only': 'Status must be pending, reviewed, accepted, or rejected',
    }),
  companyNotes: Joi.string().max(500).trim().optional(),
});