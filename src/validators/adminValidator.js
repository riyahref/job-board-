const Joi = require('joi');

const reason = Joi.string().trim().max(500).allow('');

exports.userStatus = Joi.object({ isActive: Joi.boolean().strict().required() });
exports.decision = Joi.object({ reason });
exports.moderation = Joi.object({ status: Joi.string().valid('active', 'paused', 'closed').required(), reason });
