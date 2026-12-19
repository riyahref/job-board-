const Joi = require('joi');
const { objectId } = require('../utils/rules');

exports.applySchema = Joi.object({
  coverLetter: Joi.string().max(1000).trim().allow('')
    .messages({ 'string.max': 'Cover letter cannot exceed 1000 characters' }),
  resumeId: objectId().allow(''),
});

exports.noteSchema = Joi.object({
  text: Joi.string().trim().min(1).max(1000).required()
    .messages({ 'string.empty': 'Write a note first' }),
});

exports.updateStatusSchema = Joi.object({
  status: Joi.string()
    .valid(
      'pending',
      'reviewed',
      'shortlisted',
      'interview_scheduled',
      'accepted',
      'rejected',
      'withdrawn'
    )
    .required()
    .messages({
      'any.required': 'Status is required',
      'any.only': 'Invalid application status',
    }),
  companyNotes: Joi.string().max(500).trim().optional(),
  note: Joi.string().max(500).trim().optional(),
});
