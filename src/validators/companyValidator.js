const Joi = require('joi');

exports.createCompanySchema = Joi.object({
  name: Joi.string().min(2).max(100).trim().required()
    .messages({
      'any.required': 'Company name is required',
      'string.min': 'Company name must be at least 2 characters',
    }),

  description: Joi.string().min(20).max(2000).trim().required()
    .messages({
      'any.required': 'Description is required',
      'string.min': 'Description must be at least 20 characters',
    }),

  industry: Joi.string()
    .valid(
      'Technology', 'Finance', 'Healthcare',
      'Education', 'Retail', 'Manufacturing',
      'Consulting', 'Media', 'Other'
    )
    .required()
    .messages({
      'any.required': 'Industry is required',
      'any.only': 'Please select a valid industry',
    }),

  size: Joi.string()
    .valid('1-10', '11-50', '51-200', '201-500', '501-1000', '1000+')
    .optional(),

  website: Joi.string().uri().optional()
    .messages({
      'string.uri': 'Please provide a valid URL',
    }),

  location: Joi.object({
    city:    Joi.string().trim().optional(),
    state:   Joi.string().trim().optional(),
    country: Joi.string().trim().optional(),
  }).optional(),
});

exports.updateCompanySchema = Joi.object({
  name:        Joi.string().min(2).max(100).trim(),
  description: Joi.string().min(20).max(2000).trim(),
  industry: Joi.string().valid(
    'Technology', 'Finance', 'Healthcare',
    'Education', 'Retail', 'Manufacturing',
    'Consulting', 'Media', 'Other'
  ),
  size: Joi.string()
    .valid('1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'),
  website: Joi.string().uri(),
  location: Joi.object({
    city:    Joi.string().trim(),
    state:   Joi.string().trim(),
    country: Joi.string().trim(),
  }),
}).min(1).messages({
  'object.min': 'Please provide at least one field to update',
});