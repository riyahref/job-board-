const express  = require('express');
const router   = express.Router();

const authController = require('../controllers/authController');
const validate  = require('../middleware/validate');
const { protect }    = require('../middleware/auth');
const { registerSchema, loginSchema } = require('../validators/authValidators');
const { authLimiter } = require('../middleware/rateLimiter');

// Public routes
router.post('/register', authLimiter, validate(registerSchema), authController.register);
router.post('/login',    authLimiter, validate(loginSchema),    authController.login);
router.post('/logout',   authController.logout);

// Protected routes (must be logged in)
router.get('/me', protect, authController.getMe);

module.exports = router;