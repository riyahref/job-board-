const Joi = require('joi');
const { objectId } = require('../utils/rules');

const isTimezone = (value, helpers) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return value;
  } catch {
    return helpers.message('Unknown timezone');
  }
};

// The offset is required: without it the server would read the time on its own clock.
const futureTime = () =>
  Joi.string().custom((value, helpers) => {
    const time = new Date(value);
    if (!/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:\d{2})$/.test(value) || Number.isNaN(time.getTime())) {
      return helpers.message('scheduledAt must be an ISO date and time with a timezone offset');
    }
    return time > new Date() ? time : helpers.message('scheduledAt must be a valid future date/time.');
  });

const details = {
  timezone: Joi.string().trim().max(60).custom(isTimezone),
  type: Joi.string().valid('video', 'phone', 'onsite'),
  locationOrLink: Joi.string().trim().max(500).allow(''),
  notes: Joi.string().trim().max(1000).allow(''),
};

exports.scheduleSchema = Joi.object({
  applicationId: objectId().required(),
  scheduledAt: futureTime().required(),
  participants: Joi.array().items(Joi.string().trim().max(200)).max(20),
  ...details,
});

exports.updateSchema = Joi.object({
  scheduledAt: futureTime(),
  status: Joi.string().valid('completed'),
  ...details,
}).min(1).oxor('scheduledAt', 'status');

exports.cancelSchema = Joi.object({ reason: Joi.string().trim().max(500).allow('') });
