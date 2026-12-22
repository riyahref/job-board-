#!/usr/bin/env node
/**
 * Queue analysis for every job, application and discoverable resume that has no current result.
 * The API does the same by itself, a limited number at a time. This does everything at once.
 *
 *   node scripts/reindex-ai.js           count only
 *   node scripts/reindex-ai.js --apply   queue the work
 *
 * It only adds work to the queue; a running API processes it.
 */
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const { reindex } = require('../src/services/reindex');
const { stopAIQueue } = require('../src/queues/aiQueue');

if (require.main === module) {
  const apply = process.argv.includes('--apply');
  mongoose
    .connect(process.env.MONGO_URI)
    .then(() => reindex({ apply }))
    .then((counts) => console.log(apply ? 'Queued:' : 'Would queue (run with --apply):', counts))
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await stopAIQueue();
      await mongoose.disconnect();
    });
}
