const cron = require('node-cron');
const Job  = require('../models/Job');
const { invalidateCache } = require('../middleware/cache');

const startCronJobs = () => {

  // Runs every day at midnight
  cron.schedule('0 0 * * *', async () => {
    console.log('⏰ Running job expiry cron...');

    try {
      const result = await Job.updateMany(
        {
          status: 'active',
          applicationDeadline: { $lt: new Date() },
        },
        {
          $set: { status: 'closed' },
        }
      );

      console.log(`✅ Cron: ${result.modifiedCount} jobs auto-closed`);

      if (result.modifiedCount > 0) {
        await invalidateCache(['cache:/api/v1/jobs*']);
      }

    } catch (err) {
      console.error('❌ Cron job failed:', err.message);
    }
  });

  console.log('✅ Cron jobs started');
};

module.exports = startCronJobs;