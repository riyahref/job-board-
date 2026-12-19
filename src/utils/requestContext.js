/** Carries the request id through async work, so every log line of one request can be found. */
const { AsyncLocalStorage } = require('async_hooks');
const crypto = require('crypto');

const storage = new AsyncLocalStorage();
const SAFE_ID = /^[\w-]{8,64}$/;

exports.currentRequestId = () => storage.getStore()?.requestId;

exports.requestContext = (req, res, next) => {
  const given = req.get('X-Request-Id');
  const requestId = SAFE_ID.test(given || '') ? given : crypto.randomUUID();
  res.set('X-Request-Id', requestId);
  storage.run({ requestId }, next);
};
