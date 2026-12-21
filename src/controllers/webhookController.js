const crypto = require('crypto');
const EmailDelivery = require('../models/EmailDelivery');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

const MAX_AGE_SECONDS = 5 * 60;
const STATUS = {
  'email.delivered': 'delivered',
  'email.delivery_delayed': 'delayed',
  'email.bounced': 'bounced',
  'email.failed': 'failed',
  'email.complained': 'complained',
};

/** Resend signs "<id>.<timestamp>.<body>" in the Svix format. Old messages are refused, so none can be replayed. */
function isGenuine(headers, body, secret) {
  const id = headers['svix-id'];
  const timestamp = headers['svix-timestamp'];
  if (!id || !(Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_AGE_SECONDS)) return false;
  const expected = crypto
    .createHmac('sha256', Buffer.from(secret.replace(/^whsec_/, ''), 'base64'))
    .update(`${id}.${timestamp}.`)
    .update(body)
    .digest();
  return String(headers['svix-signature'] || '')
    .split(' ')
    .some((part) => {
      const given = Buffer.from(part.replace(/^v1,/, ''), 'base64');
      return part.startsWith('v1,') && given.length === expected.length && crypto.timingSafeEqual(given, expected);
    });
}

exports.resend = catchAsync(async (req, res, next) => {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!secret) return next(new AppError('Email events are not configured.', 404));
  if (!Buffer.isBuffer(req.body) || !isGenuine(req.headers, req.body, secret)) {
    return next(new AppError('Invalid signature.', 401));
  }

  const event = JSON.parse(req.body.toString('utf8'));
  const status = STATUS[event.type];
  const providerId = event.data?.email_id;
  if (status && typeof providerId === 'string') {
    await EmailDelivery.record({ providerId, status });
    logger[status === 'delivered' ? 'info' : 'warn'](`email ${status}`, { providerId });
  }
  res.status(200).json({ success: true });
});
