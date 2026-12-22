/** Checks settings at startup, so that a mistake stops the deployment and not a later request. */
const logger = require('../utils/logger');

// Published in this repository, so anyone could use them to sign tokens or call the AI service.
const PUBLIC_SECRETS = ['hirelens-local-dev-jwt-secret', 'dev-internal-secret', 'change-me-in-production', 'your-super-secret-key'];

/** Docker Compose on one computer may use a local address. On Render, which sets RENDER, it would refuse the website. */
const isSafeClientUrl = (value, deployed) => {
  try {
    const { protocol, hostname } = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
    return deployed ? protocol === 'https:' && !local : protocol === 'https:' || (protocol === 'http:' && local);
  } catch {
    return false;
  }
};

// Browsers send the bare origin. CORS compares it as text, so "https://site/" would refuse the site itself.
const isOrigin = (value) => {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
};

const isHttpUrl = (value) => {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

/** A secret that is missing, published or short. Development only needs one to be there. */
const secretProblem = (name, value, production) => {
  if (!value) return `${name} is not set.`;
  if (production && PUBLIC_SECRETS.includes(value)) return `${name} is a published example value.`;
  if (production && value.length < 32) return `${name} is shorter than 32 characters.`;
  return null;
};

/** `isApi` is false for the AI worker, which signs no tokens and sends no email. */
function checkEnv(env = process.env, { isApi = true } = {}) {
  const production = env.NODE_ENV === 'production';
  const errors = [];
  const warnings = [];

  if (!env.MONGO_URI) errors.push('MONGO_URI is not set.');
  errors.push(production ? secretProblem('AI_INTERNAL_SECRET', env.AI_INTERNAL_SECRET, production) : null);
  if (production && env.REDIS_TLS_REJECT_UNAUTHORIZED === 'false') {
    errors.push('REDIS_TLS_REJECT_UNAUTHORIZED=false turns off certificate checks.');
  }
  if (production && env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    errors.push('NODE_TLS_REJECT_UNAUTHORIZED=0 turns off certificate checks.');
  }

  const storage = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'].filter((name) => !env[name]);
  if (storage.length) warnings.push(`Resumes cannot be stored: ${storage.join(', ')} not set.`);

  if (isApi) {
    errors.push(secretProblem('JWT_SECRET', env.JWT_SECRET, production));
    if (!env.JWT_EXPIRES_IN) errors.push('JWT_EXPIRES_IN is not set.');
    if (production && !isSafeClientUrl(env.CLIENT_URL, Boolean(env.RENDER))) {
      errors.push('CLIENT_URL must be the https address of the website. It limits who may call the API, and emails link to it.');
    } else if (env.CLIENT_URL && !isOrigin(env.CLIENT_URL)) {
      errors.push('CLIENT_URL must be an origin only, such as https://hirelens.vercel.app: no path and no trailing slash.');
    }
    if (production && !isHttpUrl(env.AI_SERVICE_URL)) {
      warnings.push('AI_SERVICE_URL is not an http(s) address: the AI features will answer 503.');
    }
    if (!env.BREVO_API_KEY || !env.EMAIL_FROM) {
      warnings.push('BREVO_API_KEY and EMAIL_FROM are not both set: no email will be sent, including password resets.');
    }
    // Optional, but a short one could be guessed, and reports carry no other proof of where they come from.
    if (env.BREVO_WEBHOOK_TOKEN) errors.push(secretProblem('BREVO_WEBHOOK_TOKEN', env.BREVO_WEBHOOK_TOKEN, production));
  }
  return { errors: errors.filter(Boolean), warnings };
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
