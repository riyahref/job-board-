const User       = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError   = require('../utils/AppError');
const { signToken } = require('../utils/jwt');
const { sendSuccess } = require('../utils/response');

// ─── Helper: create token and send response ────────────────
const createAndSendToken = (user, statusCode, res) => {
  const token = signToken(user._id, user.role);

  // Remove password from output (even though select:false,
  // on register we just created the user and it's in memory)
  user.password = undefined;

  sendSuccess(res, { token, user }, statusCode);
};

// ─── REGISTER ─────────────────────────────────────────────
exports.register = catchAsync(async (req, res, next) => {
  const { name, email, password, role } = req.body;

  // Check if email already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return next(new AppError('Email already registered. Please login.', 409));
  }

  // Create user (password hashed automatically via pre-save hook)
  const user = await User.create({ name, email, password, role });

  createAndSendToken(user, 201, res);
});

// ─── LOGIN ────────────────────────────────────────────────
exports.login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  // Find user and explicitly select password (select:false by default)
  const user = await User.findOne({ email }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    return next(new AppError('Invalid email or password', 401));
  }

  // Check if account is active
  if (!user.isActive) {
    return next(new AppError('Your account has been deactivated. Contact support.', 403));
  }

  createAndSendToken(user, 200, res);
});

// ─── GET CURRENT USER ─────────────────────────────────────
exports.getMe = catchAsync(async (req, res, next) => {
  // req.user is attached by auth middleware (built next)
  const user = await User.findById(req.user.userId);

  if (!user) {
    return next(new AppError('User no longer exists', 404));
  }

  sendSuccess(res, { user });
});

// ─── LOGOUT ───────────────────────────────────────────────
exports.logout = (req, res) => {
  // JWT is stateless — we can't invalidate it server-side
  // The client must delete the token on their end
  // In production: use a token blacklist in Redis
  sendSuccess(res, null, 200);
  // Send message separately since sendSuccess wraps data
  res.status(200).json({
    success: true,
    message: 'Logged out successfully. Please delete your token.',
  });
};