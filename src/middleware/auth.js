const { verifyToken } = require('../utils/jwt');
const User            = require('../models/User');
const AppError        = require('../utils/AppError');
const catchAsync      = require('../utils/catchAsync');
const redis           = require('../config/redis');
const logger          = require('../utils/logger');
const { DEMO_REFUSAL, isDemoMode, mayDemo } = require('../services/demo');

exports.protect = catchAsync(async (req, res, next) => {
  // 1. Get token from Authorization header
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new AppError('You are not logged in. Please log in to get access.', 401));
  }

  // 2. Verify token (throws if invalid or expired)
  const decoded = verifyToken(token);
  // decoded = { userId: '...', role: '...', jti: '...', iat: ..., exp: ... }

  // 2b. Require jti and fail closed if Redis revocation check cannot be performed
  if (!decoded.jti || typeof decoded.jti !== 'string') {
    return next(new AppError('Invalid token. Please log in again.', 401));
  }

  if (!redis || redis.status !== 'ready') {
    logger.error('Redis unavailable during JWT revocation check; failing closed.');
    return next(new AppError('Authentication service temporarily unavailable.', 503));
  }

  try {
    const isRevoked = await redis.get(`revoked:jti:${decoded.jti}`);
    if (isRevoked) {
      return next(new AppError('Token has been revoked. Please log in again.', 401));
    }
  } catch (err) {
    logger.error(`Redis revocation check failed: ${err.message}`);
    return next(new AppError('Authentication service temporarily unavailable.', 503));
  }

  // 3. Check if user still exists
  // (token valid but user was deleted after token was issued)
  const currentUser = await User.findById(decoded.userId);
  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  if (!currentUser.isActive) {
    return next(new AppError('Your account has been deactivated. Contact support.', 401));
  }

  // 4. Check if user changed password after token was issued
  if (currentUser.passwordChangedAfter(decoded.iat)) {
    return next(new AppError('Password was recently changed. Please log in again.', 401));
  }

  // 4b. Demo accounts are shared by strangers, and only exist while the demo is on
  if (currentUser.isDemo) {
    if (!isDemoMode()) return next(new AppError('The demo is closed.', 401));
    if (!mayDemo(req)) return next(new AppError(DEMO_REFUSAL, 403));
  }

  // 5. Attach user to request — available in all downstream middleware
  req.user = decoded;    // { userId, role, isDemo, iat, exp }
  req.user.isDemo = Boolean(currentUser.isDemo);
  next();
});