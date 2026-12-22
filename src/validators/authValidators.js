const Joi = require('joi');

const nameField = Joi.string().min(2).max(50).trim().required().messages({
  'string.min': 'Name must be at least 2 characters',
  'string.max': 'Name cannot exceed 50 characters',
  'any.required': 'Name is required',
});

const emailField = Joi.string().email().max(254).lowercase().trim().required().messages({
  'string.email': 'Please provide a valid email address',
  'any.required': 'Email is required',
});

const passwordField = Joi.string().min(8).max(1000).required().messages({
  'string.min': 'Password must be at least 8 characters',
  'any.required': 'Password is required',
});

// bcrypt ignores everything after 72 bytes, so a longer password would promise more than it gives.
const newPasswordField = passwordField.custom((value, helpers) =>
  Buffer.byteLength(value) > 72 ? helpers.message('Password cannot exceed 72 characters') : value
);

const tokenField = Joi.string().hex().length(64).required().messages({ 'string.*': 'This link is not valid' });

exports.registerSchema = Joi.object({
  name: nameField,
  email: emailField,
  password: newPasswordField,
  role: Joi.string()
    .valid('candidate', 'company') // users cannot self-assign 'admin'
    .default('candidate')
    .messages({ 'any.only': 'Role must be candidate or company' }),
});
exports.loginSchema = Joi.object({ email: emailField, password: passwordField });
exports.demoSchema = Joi.object({
  role: Joi.string().valid('candidate', 'company').required().messages({ 'any.*': 'Role must be candidate or company' }),
});
exports.forgotPasswordSchema = Joi.object({ email: emailField });
exports.resetPasswordSchema = Joi.object({ token: tokenField, password: newPasswordField });
exports.verifyEmailSchema = Joi.object({ token: tokenField });
exports.changePasswordSchema = Joi.object({ currentPassword: passwordField, newPassword: newPasswordField });
exports.deleteAccountSchema = Joi.object({ password: passwordField });
