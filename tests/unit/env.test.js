const { checkEnv } = require('../../src/config/env');

const good = {
  NODE_ENV: 'production', MONGO_URI: 'mongodb://db/x', JWT_SECRET: 'j'.repeat(40), JWT_EXPIRES_IN: '7d', AI_INTERNAL_SECRET: 'a'.repeat(40),
  CLIENT_URL: 'https://jobs.example.com', CLOUDINARY_CLOUD_NAME: 'n', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's',
  RESEND_API_KEY: 're_x', RESEND_WEBHOOK_SECRET: 'whsec_x', EMAIL_FROM: 'HireLens <no-reply@mail.example.com>',
  AI_SERVICE_URL: 'https://ai.example.com',
};

test('a complete production configuration has no remarks', () => {
  expect(checkEnv(good)).toEqual({ errors: [], warnings: [] });
});

test.each([
  ['JWT_SECRET', undefined], ['JWT_SECRET', 'hirelens-local-dev-jwt-secret'], ['JWT_SECRET', 'short'],
  ['AI_INTERNAL_SECRET', undefined], ['AI_INTERNAL_SECRET', 'change-me-in-production'],
  ['CLIENT_URL', undefined], ['CLIENT_URL', 'http://jobs.example.com'], ['CLIENT_URL', '*'],
  // A browser sends the bare origin, so these would refuse the website itself.
  ['CLIENT_URL', 'https://jobs.example.com/'], ['CLIENT_URL', 'https://jobs.example.com/app'],
  ['MONGO_URI', undefined], ['REDIS_TLS_REJECT_UNAUTHORIZED', 'false'], ['NODE_TLS_REJECT_UNAUTHORIZED', '0'],
])('production does not start with %s=%s', (name, value) => {
  const { errors } = checkEnv({ ...good, [name]: value });
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(name);
});

test.each([
  ['RESEND_API_KEY', undefined], ['EMAIL_FROM', 'HireLens <someone@gmail.com>'], ['RESEND_WEBHOOK_SECRET', undefined],
  ['CLOUDINARY_API_SECRET', undefined], ['AI_SERVICE_URL', undefined], ['AI_SERVICE_URL', 'hirelens-ai.onrender.com'],
])('a missing integration is a warning: %s=%s', (name, value) => {
  const result = checkEnv({ ...good, [name]: value });
  expect(result.errors).toEqual([]);
  expect(result.warnings.join()).toContain(name);
});

test('development may use the example secrets, and the worker needs no token secret', () => {
  expect(checkEnv({ MONGO_URI: 'x', JWT_SECRET: 'dev-internal-secret', JWT_EXPIRES_IN: '1d' }).errors).toEqual([]);
  expect(checkEnv({ ...good, JWT_SECRET: undefined, CLIENT_URL: undefined }, { isApi: false }).errors).toEqual([]);
});

test('until the website is deployed, a local origin is accepted and lets no deployed site call the API', () => {
  expect(checkEnv({ ...good, CLIENT_URL: 'http://localhost:3000' }).errors).toEqual([]);
});

test('without email and storage settings the API still starts, with one warning for each', () => {
  const { errors, warnings } = checkEnv({
    ...good, RESEND_API_KEY: undefined, EMAIL_FROM: undefined, RESEND_WEBHOOK_SECRET: undefined,
    CLOUDINARY_CLOUD_NAME: undefined, CLOUDINARY_API_KEY: undefined, CLOUDINARY_API_SECRET: undefined,
  });
  expect(errors).toEqual([]);
  expect(warnings).toHaveLength(2);
});
