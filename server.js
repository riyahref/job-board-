require('dotenv').config();

const app           = require('./src/app');
const connectDB     = require('./src/config/db');
const redis         = require('./src/config/redis');
const startCronJobs = require('./src/utils/cronJobs');
const logger        = require('./src/utils/logger');

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  // 1. Connect MongoDB
  await connectDB();

  // 2. Connect Redis
  try {
    await redis.connect();
    logger.info('✅ Redis connected successfully');
  } catch (err) {
    logger.warn(`⚠️ Redis unavailable: ${err.message}`);
  }

  // 3. Start cron jobs
  startCronJobs();

  // 4. Start server
  const server = app.listen(PORT, () => {
    logger.info(
      `Server running in ${process.env.NODE_ENV} mode on port ${PORT}`
    );
  });

  process.on('unhandledRejection', (err) => {
    logger.error(`Unhandled Rejection: ${err.message}`);
    server.close(() => process.exit(1));
  });

  process.on('SIGTERM', () => {
    logger.info('SIGTERM received. Shutting down gracefully...');
    server.close(() => logger.info('Process terminated.'));
  });
};

startServer();