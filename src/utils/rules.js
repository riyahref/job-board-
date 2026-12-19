const Joi = require('joi');

exports.objectId = () => Joi.string().hex().length(24).messages({ 'string.hex': 'Invalid id', 'string.length': 'Invalid id' });

/** A web address. "example.com" becomes "https://example.com"; schemes such as "javascript:" are refused. */
exports.webUrl = () =>
  Joi.string().trim().max(300).custom((value, helpers) => {
    const url = /^[a-z][a-z\d+.-]*:/i.test(value) ? value : `https://${value}`;
    try {
      const { protocol, hostname } = new URL(url);
      if (/^https?:$/.test(protocol) && hostname.includes('.')) return url;
    } catch {
      // Reported below.
    }
    return helpers.message('Please provide a valid web address, such as https://example.com');
  });

exports.escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
