const redis = require('../config/redis');
const logger = require('../utils/logger');

//cache middleware 
const cache = (ttlSeconds = 60) => async (req, res, next) => {
    if (!redis) return next();

    const key = `cache:${req.originalUrl}`;

    try {
        const cached = await redis.get(key);

        if (cached) {
            logger.debug(`Cache HIT: ${key}`);
            return res.status(200).json(JSON.parse(cached));
        }

        logger.debug(`Cache MISS: ${key}`);

        const originalJson = res.json.bind(res);
        res.json = (body) => {
            if (res.statusCode === 200) {
                redis.setex(key, ttlSeconds, JSON.stringify(body))
                  .catch(err => console.error('error setting cache: ', err.message));
            }
            return originalJson(body);
        };

        next();

    }
    catch(err) {
        console.error('Cache middleware error: ', err.message);
        next();
    }
};

// cache invalidation
const invalidateCache = async (patterns) => {
  if (!redis) return;

  try {
    for (const pattern of patterns) {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
        logger.debug(`Cache invalidated: ${pattern} (${keys.length} keys)`);
      }
    }
  } catch (err) {
    console.error('Cache invalidation error:', err.message);
  }
};

module.exports = { cache, invalidateCache };

