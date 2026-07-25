const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

// Convert Mongoose-specific errors into AppErrors
const handleCastError = (err) =>
  new AppError(`Invalid ${err.path}: ${err.value}`, 400);

const handleDuplicateKey = (err) => {
  const field = Object.keys(err.keyValue)[0];
  return new AppError(`${field} already exists. Please use a different value.`, 409);
};

const handleValidationError = (err) => {
  const messages = Object.values(err.errors).map((e) => e.message);
  return new AppError(`Validation failed: ${messages.join('. ')}`, 400);
};

const handleJWTError = () =>
  new AppError('Invalid token. Please log in again.', 401);

const handleJWTExpired = () =>
  new AppError('Your token has expired. Please log in again.', 401);

module.exports = (err, req, res, next) => {
  err.statusCode = err.statusCode || 500;

  let error = { ...err, message: err.message };

  if (err.name === 'CastError')       error = handleCastError(err);
  if (err.code === 11000)             error = handleDuplicateKey(err);
  if (err.name === 'ValidationError') error = handleValidationError(err);
  if (err.name === 'JsonWebTokenError') error = handleJWTError();
  if (err.name === 'TokenExpiredError') error = handleJWTExpired();

  if (error.isOperational) {
    logger.warn(`Operational error: ${error.message}`, {
      statusCode: error.statusCode,
      path:       req.originalUrl,
      method:     req.method,
    });
  } else {
    logger.error(`Unhandled error: ${err.message}`, {
      stack:  err.stack,
      path:   req.originalUrl,
      method: req.method,
    });
  }

  if (error.isOperational) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  res.status(500).json({
    success: false,
    message: 'Something went very wrong.',
  });
};