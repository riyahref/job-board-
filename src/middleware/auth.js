const { verifyToken } = require('../utils/jwt');
const User            = require('../models/User');
const AppError        = require('../utils/AppError');
const catchAsync      = require('../utils/catchAsync');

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
  // decoded = { userId: '...', role: '...', iat: ..., exp: ... }

  // 3. Check if user still exists
  // (token valid but user was deleted after token was issued)
  const currentUser = await User.findById(decoded.userId);
  if (!currentUser) {
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  // 4. Check if user changed password after token was issued
  if (currentUser.passwordChangedAfter(decoded.iat)) {
    return next(new AppError('Password was recently changed. Please log in again.', 401));
  }

  // 5. Attach user to request — available in all downstream middleware
  req.user = decoded;    // { userId, role, iat, exp }
  next();
});