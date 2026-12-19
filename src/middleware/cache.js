const redis = require('../config/redis');
const logger = require('../utils/logger');

//cache middleware 
const cache = (ttlSeconds = 60) => async (req, res, next) => {
    // While reconnecting, commands would wait in a queue instead of failing.
    if (!redis || redis.status !== 'ready') return next();

    const key = `cache:${req.originalUrl}`;

    try {
        const cached = await redis.get(key);

        if (cached) {
            return res.status(200).json(JSON.parse(cached));
        }

        const originalJson = res.json.bind(res);
        res.json = (body) => {
            if (res.statusCode === 200) {
                redis.setex(key, ttlSeconds, JSON.stringify(body))
                  .catch(err => logger.warn(`Cache write failed: ${err.message}`));
            }
            return originalJson(body);
        };

        next();

    }
    catch(err) {
        logger.warn(`Cache read failed: ${err.message}`);
        next();
    }
};

// cache invalidation using non-blocking SCAN
const invalidateCache = async (patterns) => {
  if (!redis || redis.status !== 'ready') return;

  try {
    for (const pattern of patterns) {
      const stream = redis.scanStream({ match: pattern, count: 100 });
      const keysToDelete = [];
      for await (const keys of stream) {
        if (keys.length > 0) {
          keysToDelete.push(...keys);
        }
      }
      if (keysToDelete.length > 0) {
        await redis.del(...keysToDelete);
      }
    }
  } catch (err) {
    logger.warn(`Cache invalidation failed: ${err.message}`);
  }
};

module.exports = { cache, invalidateCache };

