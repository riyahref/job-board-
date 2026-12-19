const Joi = require('joi');

/** Joi fields for a list. Out-of-range numbers fall back instead of failing, as they always have. */
exports.pageFields = ({ limit = 20, max = 50 } = {}) => ({
  page: Joi.number().integer().min(1).max(100000).default(1).failover(1),
  limit: Joi.number().integer().min(1).custom((v) => Math.min(v, max)).default(limit).failover(limit),
});

/**
 * Run a list query and its count. `_id` breaks ties: without it, records created in the same
 * millisecond can appear on two pages while others appear on none.
 */
exports.findPage = async (Model, filter, { page, limit }, build = (q) => q, sort = '-createdAt') => {
  const order = `${sort} ${sort.startsWith('-') ? '-' : ''}_id`;
  const [items, total] = await Promise.all([
    build(Model.find(filter)).sort(order).skip((page - 1) * limit).limit(limit),
    Model.countDocuments(filter),
  ]);
  const totalPages = Math.ceil(total / limit);
  return { items, meta: { total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 } };
};
