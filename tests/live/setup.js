/** Points the app at disposable local services. Must be required before anything in src/. */
const { LIVE_MONGO_URI, LIVE_REDIS_PORT, LIVE_AI_URL } = process.env;
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w+_live_test$/.test(LIVE_MONGO_URI || '') || !LIVE_REDIS_PORT || !LIVE_AI_URL) {
  throw new Error('Set LIVE_MONGO_URI (local, *_live_test), LIVE_REDIS_PORT and LIVE_AI_URL.');
}
Object.assign(process.env, {
  NODE_ENV: 'live-test', // the worker does not start under "test"
  JWT_SECRET: 'live-test-secret',
  JWT_EXPIRES_IN: '1h',
  REDIS_URL: '',
  REDIS_HOST: '127.0.0.1',
  REDIS_PORT: LIVE_REDIS_PORT,
  REDIS_PASSWORD: '',
  AI_SERVICE_URL: LIVE_AI_URL,
  // A test may start ./storage.js on this port. The SDK chooses between http and https once, when it loads.
  CLOUDINARY_URL: 'cloudinary://none:none@none?upload_prefix=http://127.0.0.1:15099',
  CLOUDINARY_CLOUD_NAME: 'none', CLOUDINARY_API_KEY: 'none', CLOUDINARY_API_SECRET: 'none',
  // Nothing listens here unless a test starts ./mail.js, so no test can reach the real service.
  RESEND_API_KEY: 'test-key', RESEND_API_URL: 'http://127.0.0.1:1', EMAIL_FROM: 'HireLens <test@hirelens.test>',
  RESEND_WEBHOOK_SECRET: 'whsec_bGl2ZS10ZXN0LXNlY3JldA==',
});

const mongoose = require('mongoose');
const redis = require('../../src/config/redis');

exports.connect = async () => {
  await mongoose.connect(LIVE_MONGO_URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await redis.connect();
};

exports.disconnect = async () => {
  await require('../../src/queues/aiQueue').stopAIQueue();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await redis.quit();
};
