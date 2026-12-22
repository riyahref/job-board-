const express = require('express');
const router = express.Router();

const auth = require('../controllers/authController');
const validate = require('../middleware/validate');
const { protect } = require('../middleware/auth');
const authorize = require('../middleware/authorize');
const { authLimiter, loginLimiter, demoLimiter } = require('../middleware/rateLimiter');
const schemas = require('../validators/authValidators');

// Public routes
router.post('/register', authLimiter, validate(schemas.registerSchema), auth.register);
router.post('/login', loginLimiter, validate(schemas.loginSchema), auth.login);
router.post('/demo', demoLimiter, validate(schemas.demoSchema), auth.demo);
router.post('/logout', auth.logout);
router.post('/forgot-password', authLimiter, validate(schemas.forgotPasswordSchema), auth.forgotPassword);
router.post('/reset-password', authLimiter, validate(schemas.resetPasswordSchema), auth.resetPassword);
router.post('/verify-email', authLimiter, validate(schemas.verifyEmailSchema), auth.verifyEmail);

// Protected routes (must be logged in)
router.get('/me', protect, auth.getMe);
router.patch('/password', protect, validate(schemas.changePasswordSchema), auth.changePassword);
router.post('/resend-verification', protect, authLimiter, auth.resendVerification);
router.delete('/account', protect, authorize('candidate'), validate(schemas.deleteAccountSchema), auth.deleteAccount);

module.exports = router;
