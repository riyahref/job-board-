/** Queues AI work. BullMQ ids may not contain ":", so the idempotency key is hashed. */
const crypto = require('crypto');
const AIProcessingJob = require('../models/AIProcessingJob');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const JobAnalysis = require('../models/JobAnalysis');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const { getAIQueue } = require('../queues/aiQueue');
const { jobContentHash, isCurrentAnalysis } = require('./aiAnalysis');
const { PARSER_VERSION, SCORE_VERSION, TAXONOMY_VERSION } = require('../config/aiVersions');

const STALE_AFTER_MS = 10 * 60 * 1000;
const ADD_TIMEOUT_MS = 5000;

/** Queued or running, and recently enough that a worker is plausibly still on it. */
const isInFlight = (status, updatedAt) =>
  ['QUEUED', 'PROCESSING', 'RETRYING'].includes(status) &&
  !(updatedAt && Date.now() - new Date(updatedAt).getTime() > STALE_AFTER_MS);

const queueJobId = (idempotencyKey) =>
  `ai-${crypto.createHash('sha256').update(idempotencyKey).digest('hex')}`;

async function addWithTimeout(...args) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out adding to the AI queue.')), ADD_TIMEOUT_MS);
  });
  try {
    return await Promise.race([getAIQueue().add(...args), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function enqueue({ jobType, entityId, idempotencyKey, data, requestedBy }) {
  const record = await AIProcessingJob.findOneAndUpdate(
    { idempotencyKey },
    {
      jobType,
      entityId,
      status: 'QUEUED',
      errorCode: null,
      ...(requestedBy ? { $addToSet: { requestedBy } } : {}),
    },
    { upsert: true, returnDocument: 'after' }
  );
  try {
    await addWithTimeout(
      jobType,
      { ...data, jobRecordId: record._id.toString() },
      { jobId: queueJobId(idempotencyKey) }
    );
  } catch (err) {
    logger.error(`Could not queue ${jobType}: ${err.message}`);
    await AIProcessingJob.findOneAndUpdate(
      { idempotencyKey },
      { status: 'FAILED', errorCode: 'QUEUE_UNAVAILABLE' }
    );
    throw new AppError('AI processing is temporarily unavailable. Please try again shortly.', 503);
  }
  return record;
}

/** Results are deterministic, so a current one is returned as it is, with `job: null`. */
async function enqueueResume({ userId, resumeId, source = 'saved', requestedBy }) {
  const key = { userId, resumeId, parserVersion: PARSER_VERSION };
  const existing = await ResumeAnalysis.findOne(key);
  if (isCurrentAnalysis(existing)) return { analysis: existing, job: null };
  const analysis = await ResumeAnalysis.findOneAndUpdate(
    key,
    { processingStatus: 'QUEUED', processingError: null, source },
    { upsert: true, returnDocument: 'after' }
  );
  try {
    const job = await enqueue({
      jobType: 'RESUME_PARSE',
      entityId: String(resumeId),
      idempotencyKey: `resume:${userId}:${resumeId}:${PARSER_VERSION}:${TAXONOMY_VERSION}`,
      data: { userId: String(userId), resumeId: String(resumeId), source },
      requestedBy,
    });
    return { analysis, job };
  } catch (err) {
    await ResumeAnalysis.findOneAndUpdate(key, { processingStatus: 'FAILED', processingError: err.message });
    throw err;
  }
}

async function enqueueJobAnalysis(job, requestedBy) {
  const hash = jobContentHash(job);
  const key = { jobId: job._id, jobContentHash: hash, parserVersion: PARSER_VERSION };
  const existing = await JobAnalysis.findOne(key);
  if (isCurrentAnalysis(existing)) return { analysis: existing, job: null };
  const analysis = await JobAnalysis.findOneAndUpdate(
    key,
    { analysisStatus: 'QUEUED', processingError: null },
    { upsert: true, returnDocument: 'after' }
  );
  try {
    const record = await enqueue({
      jobType: 'JOB_ANALYZE',
      entityId: String(job._id),
      idempotencyKey: `job:${job._id}:${hash}:${PARSER_VERSION}:${TAXONOMY_VERSION}`,
      data: { jobId: String(job._id), jobContentHash: hash },
      requestedBy,
    });
    return { analysis, job: record };
  } catch (err) {
    await JobAnalysis.findOneAndUpdate(key, { analysisStatus: 'FAILED', processingError: err.message });
    throw err;
  }
}

function enqueueMatch({ candidateId, resumeId, source, job, applicationId = null, requestedBy }) {
  return enqueue({
    jobType: 'MATCH_EVALUATE',
    entityId: `${candidateId}:${job._id}`,
    idempotencyKey: [
      'match', candidateId, resumeId, job._id, jobContentHash(job), SCORE_VERSION, TAXONOMY_VERSION,
    ].join(':'),
    data: {
      candidateId: String(candidateId),
      resumeId: String(resumeId),
      source,
      jobId: String(job._id),
      applicationId: applicationId && String(applicationId),
    },
    requestedBy,
  });
}

/** For work that follows another action, which must succeed even when AI processing is down. */
function inBackground(label, work) {
  Promise.resolve()
    .then(work)
    .catch((err) => logger.warn(`Background ${label} not queued: ${err.message}`));
}

module.exports = { isInFlight, queueJobId, enqueueResume, enqueueJobAnalysis, enqueueMatch, inBackground };
