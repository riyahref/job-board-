/** Finds jobs, applications and discoverable resumes without a current AI analysis, and queues them. */
const Job = require('../models/Job');
const User = require('../models/User');
const Application = require('../models/Application');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const JobAnalysis = require('../models/JobAnalysis');
const cloudinary = require('../config/cloudinary');
const { jobContentHash, isCurrentAnalysis } = require('./aiAnalysis');
const { isInFlight, enqueueJobAnalysis, enqueueResume } = require('./aiJobs');
const { PARSER_VERSION } = require('../config/aiVersions');

const RETRY_FAILED_AFTER_MS = 24 * 60 * 60 * 1000;

/** Already queued, or failed so recently that trying again would only repeat it, as with a damaged file. */
const isWaiting = (analysis) => {
  if (!analysis) return false;
  const status = analysis.processingStatus || analysis.analysisStatus;
  if (status === 'FAILED') return Date.now() - analysis.updatedAt.getTime() < RETRY_FAILED_AFTER_MS;
  return isInFlight(status, analysis.updatedAt);
};

/**
 * `apply: false` only counts. `limit` is the most to queue in one run.
 * `patient` leaves work alone that is queued or failed within a day; a person running the script wants it all.
 */
async function reindex({ apply, limit = Infinity, patient = false }) {
  const counts = { jobs: 0, applications: 0, savedResumes: 0 };
  const isFull = () => counts.jobs + counts.applications + counts.savedResumes >= limit;
  const isDone = (analysis) => isCurrentAnalysis(analysis) || (patient && isWaiting(analysis));

  for await (const job of Job.find({ status: { $ne: 'closed' } }).cursor()) {
    if (isFull()) return counts;
    const key = { jobId: job._id, jobContentHash: jobContentHash(job), parserVersion: PARSER_VERSION };
    if (isDone(await JobAnalysis.findOne(key))) continue;
    counts.jobs += 1;
    if (apply) await enqueueJobAnalysis(job);
  }

  // Without storage no resume can be read.
  if (!cloudinary.isStorageConfigured()) return counts;
  const isResumeDone = async (userId, resumeId) =>
    isDone(await ResumeAnalysis.findOne({ userId, resumeId, parserVersion: PARSER_VERSION }));

  for await (const application of Application.find({ status: { $ne: 'withdrawn' } }).select('candidate').cursor()) {
    if (isFull()) return counts;
    if (await isResumeDone(application.candidate, application._id)) continue;
    counts.applications += 1;
    if (apply) {
      await enqueueResume({ userId: application.candidate, resumeId: application._id, source: 'application' });
    }
  }

  // Other candidates decide themselves when their resume is read. Demo candidates are invented.
  const readable = { $or: [{ 'talentDiscovery.isDiscoverable': true }, { isDemo: true }] };
  for await (const user of User.find(readable).select('resumes').cursor()) {
    if (isFull()) return counts;
    const resume = user.resumes.find((r) => r.isDefault);
    if (!resume || (await isResumeDone(user._id, resume._id))) continue;
    counts.savedResumes += 1;
    if (apply) await enqueueResume({ userId: user._id, resumeId: resume._id });
  }
  return counts;
}

module.exports = { reindex, isWaiting };
