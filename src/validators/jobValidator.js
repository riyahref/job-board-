const Joi = require('joi');

exports.createJobSchema = Joi.object({
  title: Joi.string().min(3).max(100).trim().required()
    .messages({ 'any.required': 'Job title is required' }),

  description: Joi.string().min(50).max(5000).trim().required()
    .messages({
      'any.required': 'Description is required',
      'string.min': 'Description must be at least 50 characters',
    }),

  requirements: Joi.array().items(Joi.string().trim()).min(1).required()
    .messages({
      'any.required': 'Requirements are required',
      'array.min': 'At least one requirement is needed',
    }),

  skills: Joi.array().items(Joi.string().trim()).optional(),

  jobType: Joi.string()
    .valid('full-time', 'part-time', 'contract', 'internship', 'remote')
    .required()
    .messages({ 'any.required': 'Job type is required' }),

  experienceLevel: Joi.string()
    .valid('entry', 'mid', 'senior', 'lead', 'manager')
    .required()
    .messages({ 'any.required': 'Experience level is required' }),

  salary: Joi.object({
    min:       Joi.number().min(0).optional(),
    max:       Joi.number().min(0).optional(),
    currency:  Joi.string().valid('INR', 'USD', 'EUR', 'GBP').default('INR'),
    isVisible: Joi.boolean().default(true),
  }).optional(),

  location: Joi.object({
    city:     Joi.string().trim().optional(),
    state:    Joi.string().trim().optional(),
    country:  Joi.string().trim().optional(),
    isRemote: Joi.boolean().default(false),
  }).optional(),

  applicationDeadline: Joi.date().greater('now').required()
    .messages({
      'any.required': 'Application deadline is required',
      'date.greater': 'Deadline must be in the future',
    }),

  status: Joi.string().valid('active', 'draft').default('active'),
});

exports.updateJobSchema = Joi.object({
  title:               Joi.string().min(3).max(100).trim(),
  description:         Joi.string().min(50).max(5000).trim(),
  requirements:        Joi.array().items(Joi.string().trim()).min(1),
  skills:              Joi.array().items(Joi.string().trim()),
  jobType:             Joi.string().valid('full-time', 'part-time', 'contract', 'internship', 'remote'),
  experienceLevel:     Joi.string().valid('entry', 'mid', 'senior', 'lead', 'manager'),
  salary: Joi.object({
    min:       Joi.number().min(0),
    max:       Joi.number().min(0),
    currency:  Joi.string().valid('INR', 'USD', 'EUR', 'GBP'),
    isVisible: Joi.boolean(),
  }),
  location: Joi.object({
    city:     Joi.string().trim(),
    state:    Joi.string().trim(),
    country:  Joi.string().trim(),
    isRemote: Joi.boolean(),
  }),
  applicationDeadline: Joi.date().greater('now'),
  status:              Joi.string().valid('active', 'closed', 'draft'),
}).min(1).messages({
  'object.min': 'Please provide at least one field to update',
});