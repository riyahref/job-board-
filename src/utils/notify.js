const Notification = require('../models/Notification');
const logger = require('./logger');

/**
 * Create a persistent notification safely with optional idempotency key.
 */
exports.createNotification = async ({ user, type, title, message, metadata = {}, dedupeKey }) => {
  try {
    if (dedupeKey) {
      await Notification.findOneAndUpdate(
        { dedupeKey },
        { $setOnInsert: { user, type, title, message, metadata, dedupeKey } },
        { upsert: true, returnDocument: 'after' }
      );
      return;
    }
    await Notification.create({ user, type, title, message, metadata });
  } catch (err) {
    logger.warn(`Notification write failed: ${err.message}`);
  }
};
