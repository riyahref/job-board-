const AuditEvent = require('../models/AuditEvent');
const logger = require('./logger');

/**
 * Record a persistent audit event without exposing secrets or breaking primary flow.
 */
exports.recordAudit = async ({ actor, action, targetType, targetId, metadata = {} }) => {
  try {
    await AuditEvent.create({ actor, action, targetType, targetId, metadata });
  } catch (err) {
    logger.warn(`Audit event write failed: ${err.message}`);
  }
};
