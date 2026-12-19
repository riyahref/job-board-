const Joi = require('joi');

const currency = Joi.string().valid('INR', 'USD', 'EUR', 'GBP');
const isOrdered = ({ min, max }) => min === null || min === undefined || max === null || max === undefined || min <= max; // null clears a value
const salary = (withDefaults) =>
  Joi.object({
    min: Joi.number().min(0).max(1e10).allow(null),
    max: Joi.number().min(0).max(1e10).allow(null),
    currency: withDefaults ? currency.default('INR') : currency,
    isVisible: withDefaults ? Joi.boolean().default(true) : Joi.boolean(),
  }).custom((value, helpers) =>
    isOrdered(value) ? value : helpers.message('The minimum salary cannot be above the maximum')
  );

exports.isSalaryOrdered = isOrdered;

exports.createJobSchema = Joi.object({
  title: Joi.string().min(3).max(100).trim().required()
    .messages({ 'any.required': 'Job title is required' }),

  description: Joi.string().min(50).max(5000).trim().required()
    .messages({
      'any.required': 'Description is required',
      'string.min': 'Description must be at least 50 characters',
    }),

  requirements: Joi.array().items(Joi.string().trim().min(1).max(500)).max(50).min(1).required()
    .messages({
      'any.required': 'Requirements are required',
      'array.min': 'At least one requirement is needed',
    }),

  skills: Joi.array().items(Joi.string().trim().min(1).max(500)).max(50).optional(),

  jobType: Joi.string()
    .valid('full-time', 'part-time', 'contract', 'internship', 'remote')
    .required()
    .messages({ 'any.required': 'Job type is required' }),

  experienceLevel: Joi.string()
    .valid('entry', 'mid', 'senior', 'lead', 'manager')
    .required()
    .messages({ 'any.required': 'Experience level is required' }),

  salary: salary(true),

  location: Joi.object({
    city:     Joi.string().trim().max(100).allow(''),
    state:    Joi.string().trim().max(100).allow(''),
    country:  Joi.string().trim().max(100).allow(''),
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
  requirements:        Joi.array().items(Joi.string().trim().min(1).max(500)).max(50).min(1),
  skills:              Joi.array().items(Joi.string().trim().min(1).max(500)).max(50),
  jobType:             Joi.string().valid('full-time', 'part-time', 'contract', 'internship', 'remote'),
  experienceLevel:     Joi.string().valid('entry', 'mid', 'senior', 'lead', 'manager'),
  salary: salary(false),
  location: Joi.object({
    city:     Joi.string().trim().max(100).allow(''),
    state:    Joi.string().trim().max(100).allow(''),
    country:  Joi.string().trim().max(100).allow(''),
    isRemote: Joi.boolean(),
  }),
  applicationDeadline: Joi.date().greater('now'),
  status:              Joi.string().valid('active', 'paused', 'closed', 'draft'),
}).min(1).messages({
  'object.min': 'Please provide at least one field to update',
});
