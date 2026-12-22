const crypto = require('crypto');
const EmailDelivery = require('../models/EmailDelivery');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const STATUS = {
  delivered: 'delivered',
  deferred: 'delayed',
  soft_bounce: 'bounced',
  hard_bounce: 'bounced',
  blocked: 'failed',
  invalid_email: 'failed',
  error: 'failed',
  spam: 'complained',
};

const digest = (value) => crypto.createHash('sha256').update(value).digest();

/** Brevo does not sign its reports. It sends the bearer token that was given when the webhook was created. */
const isGenuine = (header, token) => crypto.timingSafeEqual(digest(String(header || '')), digest(`Bearer ${token}`));

exports.brevo = catchAsync(async (req, res, next) => {
  const token = process.env.BREVO_WEBHOOK_TOKEN;
  if (!token) return next(new AppError('Email events are not configured.', 404));
  if (!isGenuine(req.headers.authorization, token)) return next(new AppError('Invalid token.', 401));

  const status = Object.hasOwn(STATUS, req.body?.event) ? STATUS[req.body.event] : null;
  const providerId = EmailDelivery.cleanId(req.body?.['message-id']);
  if (status && providerId) {
    await EmailDelivery.record({ providerId, status });
    logger[status === 'delivered' ? 'info' : 'warn'](`email ${status}`, { providerId });
  }
  res.status(200).json({ success: true });
});
