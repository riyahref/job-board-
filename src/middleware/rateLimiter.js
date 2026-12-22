const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const redis = require('../config/redis');
const AppError = require('../utils/AppError');
const { verifyToken } = require('../utils/jwt');

const WINDOW_MS = 15 * 60 * 1000;

/** Counters live in Redis, so all API instances share them. */
async function hit(key) {
  if (!redis || redis.status !== 'ready') throw new AppError('Service temporarily unavailable. Please try again shortly.', 503);
  const totalHits = await redis.incr(key);
  let ttl = await redis.pttl(key);
  // Also repairs a counter left without an expiry by a crash, which would otherwise block for ever.
  if (ttl < 0) {
    await redis.pexpire(key, WINDOW_MS);
    ttl = WINDOW_MS;
  }
  return { totalHits, resetTime: new Date(Date.now() + ttl) };
}

class RedisRateLimitStore {
  constructor(prefix) {
    this.prefix = prefix;
  }

  increment(key) {
    return hit(`${this.prefix}${key}`);
  }

  async decrement(key) {
    if (redis?.status !== 'ready') return;
    // The window may have ended meanwhile; do not leave a negative counter behind.
    if ((await redis.decr(`${this.prefix}${key}`)) < 0) await this.resetKey(key);
  }

  async resetKey(key) {
    if (redis?.status === 'ready') await redis.del(`${this.prefix}${key}`);
  }
}

const limiter = ({ prefix, message, ...options }) =>
  rateLimit({
    windowMs: WINDOW_MS,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: false,
    store: new RedisRateLimitStore(prefix),
    message: { success: false, message },
    ...options,
  });

/** One account is one person, except in the demo, where strangers share it and must not use up each other's requests. */
const accountKey = ({ userId, isDemo }, req) => (isDemo ? `${userId}:${rateLimit.ipKeyGenerator(req.ip)}` : userId);

/** The signed-in user's key, when the token is genuine. Whether it is still allowed is for `protect`. */
const userOf = (req) => {
  if (req.rateLimitUser === undefined) {
    const header = req.headers.authorization || '';
    try {
      req.rateLimitUser = header.startsWith('Bearer ') ? accountKey(verifyToken(header.slice(7)), req) : null;
    } catch {
      req.rateLimitUser = null;
    }
  }
  return req.rateLimitUser;
};

// Per account when signed in, so that people behind one address do not block each other.
// Lets requests through when Redis is down: public pages keep working, and `protect` fails closed.
exports.apiLimiter = limiter({
  prefix: 'rl:api:',
  limit: (req) => (userOf(req) ? 600 : 300),
  keyGenerator: (req) => userOf(req) || rateLimit.ipKeyGenerator(req.ip),
  passOnStoreError: true,
  message: 'Too many requests. Please try again in 15 minutes.',
});

// Registration and requests that send email.
exports.authLimiter = limiter({
  prefix: 'rl:auth:',
  limit: 10,
  message: 'Too many attempts from this address. Please try again in 15 minutes.',
});

// Only failures count, so an office can sign in from one address.
exports.loginLimiter = limiter({
  prefix: 'rl:login:',
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many failed attempts from this address. Please try again in 15 minutes.',
});

// Needs no password, so only the address limits it.
exports.demoLimiter = limiter({
  prefix: 'rl:demo:',
  limit: 20,
  message: 'The demo was opened too often from this address. Please try again in 15 minutes.',
});

// Per account, so that changing IP address does not help. Must run after `protect`.
exports.talentSearchLimiter = limiter({
  prefix: 'rl:talent:',
  limit: 60,
  keyGenerator: (req) => accountKey(req.user, req),
  message: 'Too many talent searches. Please try again in 15 minutes.',
});

// Reads a file on every request, so it costs more than other pages.
exports.atsLimiter = limiter({
  prefix: 'rl:ats:',
  limit: 30,
  keyGenerator: (req) => accountKey(req.user, req),
  message: 'Too many resume checks. Please try again in 15 minutes.',
});

// The free language model answers a small number of questions a day for everyone together.
exports.atsAdviceLimiter = limiter({
  prefix: 'rl:ats-advice:',
  limit: 8,
  keyGenerator: (req) => accountKey(req.user, req),
  message: 'Too many requests for advice. Please try again in 15 minutes.',
});

// ─── Wrong passwords per account, from any address ─────────
const MAX_FAILURES = 20;
const failureKey = (email) => `rl:account:${crypto.createHash('sha256').update(email).digest('hex')}`;

exports.passwordAttempts = {
  async check(email) {
    if (Number(await redis.get(failureKey(email))) >= MAX_FAILURES) {
      throw new AppError('Too many failed attempts for this account. Please try again in 15 minutes or reset your password.', 429);
    }
  },
  failed: (email) => hit(failureKey(email)),
  clear: (email) => redis.del(failureKey(email)),
};
