const Joi = require('joi');

//reusable field definitions
const nameField = Joi.string().min(2).max(30).trim().required().messages({
    'string.min': 'Name must be at least 2 characters',
    'string.max': 'Name cannot exceed 50 characters',
    'any.required': 'Name is required',
});

const emailField = Joi.string().email().lowercase().trim().required()
  .messages({
    'string.email': 'Please provide a valid email address',
    'any.required': 'Email is required',
  });

const passwordField = Joi.string().min(8).required()
  .messages({
    'string.min': 'Password must be at least 8 characters',
    'any.required': 'Password is required',
  });

// ─── Schemas ───────────────────────────────────────────────
exports.registerSchema = Joi.object({
  name:     nameField,
  email:    emailField,
  password: passwordField,
  role: Joi.string()
    .valid('candidate', 'company')   // users cannot self-assign 'admin'
    .default('candidate')
    .messages({
      'any.only': 'Role must be candidate or company',
    }),
});

exports.loginSchema = Joi.object({
  email:    emailField,
  password: passwordField,
});