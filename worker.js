/**
 * Runs the AI queue worker as its own process. Set AI_WORKER_MODE=separate on the API so that it
 * only adds work. Any number of workers may run; BullMQ gives each job to one of them.
 */
require('dotenv').config();
require('./src/config/network');

const fs = require('fs');
const os = require('os');
const path = require('path');
const mongoose = require('mongoose');
const { requireEnv } = require('./src/config/env');
const connectDB = require('./src/config/db');
const { getAIQueue, startAIWorker, stopAIQueue } = require('./src/queues/aiQueue');
const logger = require('./src/utils/logger');

const HEARTBEAT = path.join(os.tmpdir(), 'ai-worker-alive');
const HEARTBEAT_MS = 10000;

/** `node worker.js --check` is the container health check: fails when the heartbeat is old. */
if (process.argv.includes('--check')) {
  const age = fs.existsSync(HEARTBEAT) ? Date.now() - fs.statSync(HEARTBEAT).mtimeMs : Infinity;
  process.exit(age < HEARTBEAT_MS * 4 ? 0 : 1);
}

async function start() {
  requireEnv({ isApi: false });
  await connectDB();
  const worker = startAIWorker();
  await worker.waitUntilReady();
  logger.info('AI worker started');

  let checking = false; // While Redis is away the call below waits, so do not stack up more.
  const beat = async () => {
    if (checking) return;
    checking = true;
    try {
      await getAIQueue().getJobCounts(); // A real round trip to Redis.
      if (worker.isRunning() && mongoose.connection.readyState === 1) fs.writeFileSync(HEARTBEAT, '');
    } finally {
      checking = false;
    }
  };
  await beat();
  const timer = setInterval(() => beat().catch((err) => logger.error(`Heartbeat failed: ${err.message}`)), HEARTBEAT_MS);

  let stopping = false;
  const stop = async (signal) => {
    if (stopping) return;
    stopping = true;
    logger.info(`${signal} received. Finishing current AI jobs...`);
    clearInterval(timer);
    try {
      await stopAIQueue(); // Waits for running jobs. If killed first, another worker picks them up.
      await mongoose.connection.close();
    } catch (err) {
      logger.error(`Worker shutdown error: ${err.message}`);
    }
    process.exit(0);
  };
  process.on('SIGTERM', () => stop('SIGTERM'));
  process.on('SIGINT', () => stop('SIGINT'));
}

start().catch((err) => {
  logger.error(`AI worker could not start: ${err.message}`);
  process.exit(1);
});
