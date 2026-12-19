/** Checks settings at startup, so that a mistake stops the deployment and not a later request. */
const logger = require('../utils/logger');

// Published in this repository, so anyone could use them to sign tokens or call the AI service.
const PUBLIC_SECRETS = ['hirelens-local-dev-jwt-secret', 'dev-internal-secret', 'change-me-in-production', 'your-super-secret-key'];

function checkEnv(env = process.env, { needsJwt = true } = {}) {
  const errors = [];
  const warnings = [];
  const production = env.NODE_ENV === 'production';

  if (!env.MONGO_URI) errors.push('MONGO_URI is not set.');
  if (needsJwt) {
    if (!env.JWT_SECRET) errors.push('JWT_SECRET is not set.');
    else if (production && PUBLIC_SECRETS.includes(env.JWT_SECRET)) errors.push('JWT_SECRET is a published example value.');
    else if (production && env.JWT_SECRET.length < 32) warnings.push('JWT_SECRET is shorter than 32 characters.');
    if (!env.JWT_EXPIRES_IN) errors.push('JWT_EXPIRES_IN is not set.');
    if (production && !env.CLIENT_URL) warnings.push('CLIENT_URL is not set: any site may call this API, and email links will not work.');
    if (!env.EMAIL_HOST) warnings.push('EMAIL_HOST is not set: no email will be sent, including password resets.');
  }
  if (production && PUBLIC_SECRETS.includes(env.AI_INTERNAL_SECRET)) errors.push('AI_INTERNAL_SECRET is a published example value.');
  if (production && !env.AI_INTERNAL_SECRET) warnings.push('AI_INTERNAL_SECRET is not set: AI features will not work.');
  if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
    warnings.push('Cloudinary is not configured: resumes cannot be uploaded.');
  }
  return { errors, warnings };
}

/** Log every problem; stop when the process could not run safely. */
function requireEnv(options) {
  const { errors, warnings } = checkEnv(process.env, options);
  warnings.forEach((w) => logger.warn(`Configuration: ${w}`));
  if (!errors.length) return;
  errors.forEach((e) => logger.error(`Configuration: ${e}`));
  throw new Error('Invalid configuration.');
}

module.exports = { checkEnv, requireEnv };
