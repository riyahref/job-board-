const { checkEnv } = require('../../src/config/env');

const good = {
  NODE_ENV: 'production', MONGO_URI: 'mongodb://db/x', JWT_SECRET: 'j'.repeat(40), JWT_EXPIRES_IN: '7d', AI_INTERNAL_SECRET: 'a'.repeat(40),
  CLIENT_URL: 'https://jobs.example.com', CLOUDINARY_CLOUD_NAME: 'n', CLOUDINARY_API_KEY: 'k', CLOUDINARY_API_SECRET: 's',
  BREVO_API_KEY: 'x', BREVO_WEBHOOK_TOKEN: 'w'.repeat(40), EMAIL_FROM: 'HireLens <someone@gmail.com>',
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
  ['MONGO_URI', undefined], ['REDIS_TLS_REJECT_UNAUTHORIZED', 'false'], ['BREVO_WEBHOOK_TOKEN', 'short'], ['NODE_TLS_REJECT_UNAUTHORIZED', '0'],
])('production does not start with %s=%s', (name, value) => {
  const { errors } = checkEnv({ ...good, [name]: value });
  expect(errors).toHaveLength(1);
  expect(errors[0]).toContain(name);
});

test.each([
  ['BREVO_API_KEY', undefined], ['EMAIL_FROM', undefined],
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

test('a local website address is accepted in Docker Compose but not on Render', () => {
  expect(checkEnv({ ...good, CLIENT_URL: 'http://localhost:3000' }).errors).toEqual([]);
  expect(checkEnv({ ...good, RENDER: 'true' }).errors).toEqual([]);
  for (const CLIENT_URL of ['http://localhost:3000', 'https://localhost:3000', 'http://127.0.0.1']) {
    expect(checkEnv({ ...good, RENDER: 'true', CLIENT_URL }).errors.join()).toContain('CLIENT_URL');
  }
});

test('without email and storage settings the API still starts, with one warning for each', () => {
  const { errors, warnings } = checkEnv({
    ...good, BREVO_API_KEY: undefined, EMAIL_FROM: undefined, BREVO_WEBHOOK_TOKEN: undefined,
    CLOUDINARY_CLOUD_NAME: undefined, CLOUDINARY_API_KEY: undefined, CLOUDINARY_API_SECRET: undefined,
  });
  expect(errors).toEqual([]);
  expect(warnings).toHaveLength(2);
});
