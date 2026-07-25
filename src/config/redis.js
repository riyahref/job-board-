const Redis = require('ioredis');

const redis = process.env.REDIS_URL
  ? new Redis(process.env.REDIS_URL, {
      tls: { rejectUnauthorized: false },
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 500, 3000);
      },
      lazyConnect: true,
    })
  : new Redis({
      host:     process.env.REDIS_HOST || 'redis',
      port:     parseInt(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD || undefined,
      retryStrategy: (times) => {
        if (times > 3) return null;
        return Math.min(times * 500, 3000);
      },
      lazyConnect: true,
    });

redis.on('connect',      () => console.log('✅ Redis connected'));
redis.on('ready',        () => console.log('✅ Redis ready'));
redis.on('error',        (err) => console.error('Redis error:', err.message));
redis.on('reconnecting', () => console.log('Redis reconnecting...'));

module.exports = redis;