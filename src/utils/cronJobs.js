const cron = require('node-cron');
const Job = require('../models/Job');
const Application = require('../models/Application');
const logger = require('./logger');
const { invalidateCache } = require('../middleware/cache');
const { retryFileDeletions } = require('../services/aiAnalysis');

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

/** The counter is kept by separate writes, so a crash between two of them leaves it wrong. */
const repairApplicationCounts = async () => {
  const counts = new Map(
    (await Application.aggregate([{ $group: { _id: '$job', n: { $sum: 1 } } }])).map(({ _id, n }) => [String(_id), n])
  );
  let repaired = 0;
  for await (const job of Job.find({ $or: [{ totalApplications: { $ne: 0 } }, { _id: { $in: [...counts.keys()] } }] })
    .select('totalApplications').lean().cursor()) {
    const n = counts.get(String(job._id)) || 0;
    if (job.totalApplications === n) continue;
    // Only if nobody applied meanwhile.
    await Job.updateOne({ _id: job._id, totalApplications: job.totalApplications }, { totalApplications: n });
    repaired += 1;
  }
  if (repaired) logger.warn(`Repaired the application count of ${repaired} jobs`);
};

const safely = (label, work) => () => work().catch((err) => logger.error(`${label} failed: ${err.message}`));

/** Every task may run in several API instances at once. */
module.exports = () => {
  const tasks = [
    cron.schedule('0 0 * * *', closeExpiredJobs),
    cron.schedule('30 0 * * *', safely('Repairing application counts', repairApplicationCounts)),
    cron.schedule('15 * * * *', safely('Deleting stored files', retryFileDeletions)),
  ];
  return { stop: () => tasks.forEach((task) => task.stop()) };
};
module.exports.closeExpiredJobs = closeExpiredJobs;
module.exports.repairApplicationCounts = repairApplicationCounts;
