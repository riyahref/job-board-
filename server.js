require('dotenv').config();
require('./src/config/network');

const mongoose = require('mongoose');
const { requireEnv } = require('./src/config/env');
const app = require('./src/app');
const connectDB = require('./src/config/db');
const redis = require('./src/config/redis');
const startCronJobs = require('./src/utils/cronJobs');
const { startAIWorker, stopAIQueue } = require('./src/queues/aiQueue');
const { finishEmails } = require('./src/utils/email');
const logger = require('./src/utils/logger');

const PORT = process.env.PORT || 5000;
const separateWorker = process.env.AI_WORKER_MODE === 'separate';
// Docker waits 10 s before it kills the process. With the worker inside, a running AI job needs longer.
const SHUTDOWN_LIMIT_MS = separateWorker ? 8000 : 25000;

async function start() {
  requireEnv();
  await connectDB();

  // Not fatal: public pages work without Redis, and the client keeps reconnecting.
  await redis.connect().catch((err) => logger.warn(`Redis unavailable: ${err.message}`));

  const cronTask = startCronJobs();
  if (!separateWorker) startAIWorker();

  const server = app.listen(PORT, (err) => {
    if (err) {
      logger.error(`Could not listen on port ${PORT}: ${err.message}`);
      process.exit(1);
    }
    logger.info(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
  });

  let stopping = false;
  const shutdown = async (reason, exitCode = 0) => {
    if (stopping) return;
    stopping = true;
    logger.info(`${reason}: shutting down`);
    setTimeout(() => {
      logger.error('Shutdown took too long; stopping now.');
      process.exit(1);
    }, SHUTDOWN_LIMIT_MS).unref();

    cronTask.stop();
    // Lets running requests finish. Their connections would otherwise stay open for the next request.
    const closeIdle = setInterval(() => server.closeIdleConnections(), 100);
    await new Promise((resolve) => server.close(resolve));
    clearInterval(closeIdle);
    for (const close of [finishEmails, stopAIQueue, () => mongoose.connection.close(), () => redis.quit()]) {
      await Promise.resolve().then(close).catch((err) => logger.error(`Shutdown cleanup error: ${err.message}`));
    }
    logger.info('Process terminated.');
    process.exit(exitCode);
  };

  process.on('unhandledRejection', (err) => {
    logger.error(`Unhandled rejection: ${err?.message}`, { stack: err?.stack });
    void shutdown('Unhandled rejection', 1);
  });
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

start().catch((err) => {
  logger.error(`Could not start: ${err.message}`);
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 500).unref(); // Time to write the log.
});
