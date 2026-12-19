const cron = require('node-cron');
const Job = require('../models/Job');
const logger = require('./logger');
const { invalidateCache } = require('../middleware/cache');

/** Safe to run in several API instances: closing a closed job changes nothing. */
const closeExpiredJobs = async () => {
  try {
    const { modifiedCount } = await Job.updateMany(
      { status: 'active', applicationDeadline: { $lt: new Date() } },
      { $set: { status: 'closed' } }
    );
    logger.info(`Closed ${modifiedCount} expired jobs`);
    if (modifiedCount > 0) await invalidateCache(['cache:/api/v1/jobs*']);
  } catch (err) {
    logger.error(`Closing expired jobs failed: ${err.message}`);
  }
};

module.exports = () => cron.schedule('0 0 * * *', closeExpiredJobs);
module.exports.closeExpiredJobs = closeExpiredJobs;
