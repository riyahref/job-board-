const Redis = require('ioredis');
const logger = require('../utils/logger');

const redisTls = { rejectUnauthorized: process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false' };

// Keep trying. Giving up would leave every authenticated request failing until a restart.
const retryStrategy = (times) => Math.min(times * 500, 3000);

// A Redis that accepts connections but does not answer must not hold requests open.
const COMMAND_TIMEOUT_MS = 3000;

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, {
      tls: redisTls,
      retryStrategy,
      commandTimeout: COMMAND_TIMEOUT_MS,
      lazyConnect: true,
    })
  : new Redis({
      host:     process.env.REDIS_HOST || 'redis',
      port:     parseInt(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      retryStrategy,
      commandTimeout: COMMAND_TIMEOUT_MS,
      lazyConnect: true,
    });

redis.on('ready', () => logger.info('Redis ready'));
redis.on('error', (err) => logger.error(`Redis error: ${err.message}`));
redis.on('reconnecting', () => logger.warn('Redis reconnecting'));

module.exports = redis;
module.exports.redisTls = redisTls;
