const bcrypt = require('bcrypt');
const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { signToken, verifyToken } = require('../utils/jwt');
const { sendSuccess } = require('../utils/response');
const { recordAudit } = require('../utils/audit');
const { isEmailEnabled, sendPasswordReset, sendEmailVerification } = require('../utils/email');
const { passwordAttempts } = require('../middleware/rateLimiter');
const { createToken, redeemToken, deleteCandidate } = require('../services/accounts');
const { DEMO_EMAILS, isDemoMode } = require('../services/demo');
const redis = require('../config/redis');
const logger = require('../utils/logger');

const RESET_MINUTES = 30;
const VERIFY_MINUTES = 24 * 60;
// Better than promising a message that never comes.
const requireEmail = () => {
  if (!isEmailEnabled()) throw new AppError('Email is not available at the moment. Please contact support.', 503);
};
const UNUSED_HASH = bcrypt.hashSync('no such account', 12);

const sendSession = (res, user, statusCode = 200) => {
  user.password = undefined;
  sendSuccess(res, { token: signToken(user._id, user.role, { isDemo: user.isDemo }), user }, statusCode);
};

const sendVerification = async (user) =>
  sendEmailVerification({
    name: user.name, email: user.email, token: await createToken(user, 'emailVerification', VERIFY_MINUTES),
  });

/** Compare a password, counting failures per account. */
async function checkPassword(user, email, password) {
  await passwordAttempts.check(email);
  // Compare even without a user, so that the time taken does not show which emails exist.
  const correct = await bcrypt.compare(password, user?.password || UNUSED_HASH);
  if (user && correct) {
    await passwordAttempts.clear(email);
    return true;
  }
  await passwordAttempts.failed(email);
  return false;
}

// ─── REGISTER ─────────────────────────────────────────────
exports.register = catchAsync(async (req, res, next) => {
  const { name, email, password, role } = req.body;

  if (await User.findOne({ email })) {
    return next(new AppError('Email already registered. Please login.', 409));
  }

  const user = await User.create({ name, email, password, role });
  await sendVerification(user);
  sendSession(res, user, 201);
});

// ─── LOGIN ────────────────────────────────────────────────
exports.login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+password');

  if (!(await checkPassword(user, email, password))) {
    return next(new AppError('Invalid email or password', 401));
  }
  if (!user.isActive) {
    return next(new AppError('Your account has been deactivated. Contact support.', 403));
  }
  sendSession(res, user);
});

// ─── DEMO ─────────────────────────────────────────────────
// Opens a shared account without a password. What it may do is decided in services/demo.js.
exports.demo = catchAsync(async (req, res, next) => {
  if (!isDemoMode()) return next(new AppError('The demo is not available.', 404));
  const user = await User.findOne({ email: DEMO_EMAILS[req.body.role], isDemo: true, isActive: true });
  if (!user) return next(new AppError('The demo is not set up yet.', 503));
  sendSession(res, user);
});

// ─── GET CURRENT USER ─────────────────────────────────────
exports.getMe = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId);
  if (!user) {
    return next(new AppError('User no longer exists', 404));
  }
  sendSuccess(res, { user });
});

// ─── LOGOUT ───────────────────────────────────────────────
exports.logout = catchAsync(async (req, res, next) => {
  const header = req.headers.authorization || '';
  let decoded = null;
  try {
    if (header.startsWith('Bearer ')) decoded = verifyToken(header.slice(7));
  } catch {
    // Already invalid, so there is nothing to revoke.
  }

  const ttl = decoded?.jti && decoded.exp ? decoded.exp - Math.floor(Date.now() / 1000) : 0;
  if (ttl > 0) {
    try {
      if (redis.status !== 'ready') throw new Error('Redis is not ready');
      await redis.setex(`revoked:jti:${decoded.jti}`, ttl, '1');
    } catch (err) {
      // Saying "logged out" here would leave a working token behind without anyone knowing.
      logger.error(`Token not revoked at logout: ${err.message}`);
      return next(new AppError('You could not be logged out on the server. Please try again shortly.', 503));
    }
  }

  return res.status(200).json({ success: true, message: 'Logged out successfully.' });
});

// ─── CHANGE PASSWORD ──────────────────────────────────────
exports.changePassword = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('+password');
  if (!(await checkPassword(user, user.email, req.body.currentPassword))) {
    return next(new AppError('Your current password is not correct.', 400));
  }
  user.password = req.body.newPassword;
  await user.save();
  await recordAudit({ actor: user._id, action: 'password_changed', targetType: 'user', targetId: user._id });
  sendSession(res, user); // Earlier tokens no longer work, including the one used here.
});

// ─── FORGOTTEN PASSWORD ───────────────────────────────────
exports.forgotPassword = catchAsync(async (req, res) => {
  requireEmail();
  const user = await User.findOne({ email: req.body.email, isActive: true });
  if (user) {
    sendPasswordReset({
      name: user.name, email: user.email, token: await createToken(user, 'passwordReset', RESET_MINUTES),
    });
  }
  sendSuccess(res, { message: 'If that address has an account, a link to choose a new password is on its way.' });
});

exports.resetPassword = catchAsync(async (req, res, next) => {
  // Receiving the link also proves that the address is theirs.
  const user = await redeemToken('passwordReset', req.body.token, { isEmailVerified: true });
  if (!user) {
    return next(new AppError('This link has expired or was already used. Please ask for a new one.', 400));
  }
  user.password = req.body.password;
  await user.save();
  await passwordAttempts.clear(user.email);
  await recordAudit({ actor: user._id, action: 'password_reset', targetType: 'user', targetId: user._id });
  sendSuccess(res, { message: 'Your password was changed. Please sign in.' });
});

// ─── EMAIL ADDRESS ────────────────────────────────────────
exports.verifyEmail = catchAsync(async (req, res, next) => {
  const user = await redeemToken('emailVerification', req.body.token, { isEmailVerified: true });
  if (!user) {
    return next(new AppError('This link has expired or was already used. You can ask for a new one in Settings.', 400));
  }
  sendSuccess(res, { message: 'Your email address is confirmed.' });
});

exports.resendVerification = catchAsync(async (req, res) => {
  requireEmail();
  const user = await User.findById(req.user.userId);
  if (!user.isEmailVerified) await sendVerification(user);
  sendSuccess(res, {
    message: user.isEmailVerified ? 'Your email address is already confirmed.' : 'We sent you a new link.',
  });
});

// ─── DELETE ACCOUNT (candidates) ──────────────────────────
exports.deleteAccount = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('+password');
  if (!(await checkPassword(user, user.email, req.body.password))) {
    return next(new AppError('Your password is not correct.', 400));
  }
  await deleteCandidate(user._id);
  sendSuccess(res, null, 204);
});
