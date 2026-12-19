#!/usr/bin/env node
/**
 * Queue analysis for every job, application and discoverable resume that has no current result.
 * Run after upgrading the parser or taxonomy.
 *
 *   node scripts/reindex-ai.js           count only
 *   node scripts/reindex-ai.js --apply   queue the work
 *
 * It only adds work to the queue; a running API processes it.
 */
require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const Job = require('../src/models/Job');
const User = require('../src/models/User');
const Application = require('../src/models/Application');
const ResumeAnalysis = require('../src/models/ResumeAnalysis');
const JobAnalysis = require('../src/models/JobAnalysis');
const { jobContentHash, isCurrentAnalysis } = require('../src/services/aiAnalysis');
const { enqueueJobAnalysis, enqueueResume } = require('../src/services/aiJobs');
const { stopAIQueue } = require('../src/queues/aiQueue');
const { PARSER_VERSION } = require('../src/config/aiVersions');

async function reindex({ apply }) {
  const counts = { jobs: 0, applications: 0, savedResumes: 0 };

  for await (const job of Job.find({ status: { $ne: 'closed' } }).cursor()) {
    const analysis = await JobAnalysis.findOne({
      jobId: job._id, jobContentHash: jobContentHash(job), parserVersion: PARSER_VERSION, analysisStatus: 'COMPLETED',
    });
    if (isCurrentAnalysis(analysis)) continue;
    counts.jobs += 1;
    if (apply) await enqueueJobAnalysis(job);
  }

  const resumeIsCurrent = async (userId, resumeId) =>
    isCurrentAnalysis(
      await ResumeAnalysis.findOne({ userId, resumeId, parserVersion: PARSER_VERSION, processingStatus: 'COMPLETED' })
    );

  for await (const application of Application.find({ status: { $ne: 'withdrawn' } }).select('candidate').cursor()) {
    if (await resumeIsCurrent(application.candidate, application._id)) continue;
    counts.applications += 1;
    if (apply) {
      await enqueueResume({ userId: application.candidate, resumeId: application._id, source: 'application' });
    }
  }

  for await (const user of User.find({ 'talentDiscovery.isDiscoverable': true }).select('resumes').cursor()) {
    const resume = user.resumes.find((r) => r.isDefault);
    if (!resume || (await resumeIsCurrent(user._id, resume._id))) continue;
    counts.savedResumes += 1;
    if (apply) await enqueueResume({ userId: user._id, resumeId: resume._id });
  }
  return counts;
}

module.exports = { reindex };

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
