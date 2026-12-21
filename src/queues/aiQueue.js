const { Queue, Worker, UnrecoverableError } = require('bullmq');
const { redisTls } = require('../config/redis');
const logger = require('../utils/logger');
const Job = require('../models/Job');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const JobAnalysis = require('../models/JobAnalysis');
const JobMatch = require('../models/JobMatch');
const AIProcessingJob = require('../models/AIProcessingJob');
const { createNotification } = require('../utils/notify');
const { evaluateMatchViaAI } = require('../services/aiClient');
const {
  analyzeResume,
  ensureResumeAnalysis,
  ensureJobAnalysis,
  purgeResume,
  purgeJob,
} = require('../services/aiAnalysis');
const { PARSER_VERSION } = require('../config/aiVersions');

const QUEUE_NAME = 'hirelens-ai-jobs';

let aiQueue = null;
let aiWorker = null;

const getBullConnection = () => {
  if (process.env.REDIS_URL) {
    return { url: process.env.REDIS_URL, tls: redisTls };
  }
  return {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
  };
};

// Shown to the candidate or recruiter. Raw errors stay in the logs.
const USER_MESSAGES = {
  EMPTY_FILE: 'This file is empty.',
  FILE_TOO_LARGE: 'This file is too large to analyze.',
  UNSUPPORTED_FORMAT: 'This file type cannot be analyzed. Please upload a PDF.',
  CORRUPTED_PDF: 'This PDF could not be read. It may be damaged.',
  CORRUPTED_DOCX: 'This document could not be read. It may be damaged.',
  ENCRYPTED_PDF: 'This PDF is password protected. Please upload an unlocked copy.',
  NO_EXTRACTABLE_TEXT: 'No readable text was found. Scanned images are not supported yet.',
  STORAGE_NOT_CONFIGURED: 'Resume storage is not available on this server yet.',
};
const DEFAULT_MESSAGE = 'Processing failed. Please try again later.';

/** Track a job record from start to finish around the actual work. */
async function tracked(jobRecordId, work) {
  const startedAt = Date.now();
  await AIProcessingJob.findByIdAndUpdate(jobRecordId, {
    status: 'PROCESSING',
    startedAt: new Date(),
    $inc: { attemptCount: 1 },
  });
  let result;
  try {
    result = await work();
  } catch (err) {
    // Retrying cannot fix a bad file or a deleted resume.
    if (err.upstreamStatus === 422 || err.upstreamStatus === 413 || ['RESUME_NOT_FOUND', 'JOB_NOT_FOUND', 'STORAGE_NOT_CONFIGURED'].includes(err.code)) {
      throw Object.assign(new UnrecoverableError(err.message), { code: err.code });
    }
    throw err;
  }
  await AIProcessingJob.findByIdAndUpdate(jobRecordId, {
    status: 'COMPLETED',
    completedAt: new Date(),
    durationMs: Date.now() - startedAt,
  });
  return result;
}

async function processResumeJob({ userId, resumeId, source = 'saved', jobRecordId }) {
  await tracked(jobRecordId, async () => {
    const { filename } = await analyzeResume({ userId, resumeId, source });
    if (source !== 'saved') return;
    await createNotification({
      user: userId,
      type: 'recruiter_activity',
      title: 'Resume Analysis Ready',
      message: `Your resume "${filename}" has been analyzed.`,
      metadata: { resumeId },
      dedupeKey: `resume_analyzed:${jobRecordId}`,
    });
  });
}

async function processJobAnalysis({ jobId, jobRecordId }) {
  await tracked(jobRecordId, async () => {
    const job = await Job.findById(jobId);
    if (!job) throw new UnrecoverableError('Job not found.');
    await ensureJobAnalysis(job);
  });
}

async function processMatchJob({ candidateId, resumeId, source = 'saved', jobId, applicationId, jobRecordId }) {
  await tracked(jobRecordId, async () => {
    const job = await Job.findById(jobId);
    if (!job) throw new UnrecoverableError('Job not found.');

    const resumeAnalysis = await ensureResumeAnalysis({ userId: candidateId, resumeId, source });
    const jobAnalysis = await ensureJobAnalysis(job);
    const { match } = await evaluateMatchViaAI({
      parsed_resume: resumeAnalysis.extractedData,
      parsed_job: jobAnalysis.parsedRequirements,
    });

    await JobMatch.findOneAndUpdate(
      { candidateId, resumeId, jobId, scoreVersion: match.score_version },
      {
        applicationId: applicationId || null,
        evaluationStatus: match.status,
        overallScore: match.overall_score,
        taxonomyVersion: match.taxonomy_version,
        jobContentHash: jobAnalysis.jobContentHash,
        dimensions: match.dimensions,
        requirements: match.requirements,
        confidence: match.confidence,
        strengths: match.strengths,
        skillGaps: match.skill_gaps,
        recommendations: match.recommendations,
        limitations: match.limitations,
        explanation: match.explanation,
        notice: match.decision_support_notice,
        modelMetadata: { processingMode: match.processing_mode, asOf: match.as_of },
      },
      { upsert: true, returnDocument: 'after' }
    );

    // Same check as in analyzeResume: do not leave a score behind for a deleted resume.
    if (!(await ResumeAnalysis.exists({ _id: resumeAnalysis._id }))) {
      await purgeResume({ userId: candidateId, resumeId });
      throw new UnrecoverableError('Resume was deleted during processing.');
    }
    if (!(await Job.exists({ _id: jobId }))) {
      await purgeJob(jobId);
      throw new UnrecoverableError('Job was deleted during processing.');
    }
  });
}

async function onJobFailed(job, err) {
  logger.error(`AI job ${job?.name} ${job?.data?.jobRecordId} failed: ${err.message}`);
  if (!job?.data?.jobRecordId) return;
  const isFinal = err.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts?.attempts || 3);
  await AIProcessingJob.findByIdAndUpdate(job.data.jobRecordId, {
    status: isFinal ? 'FAILED' : 'RETRYING',
    errorCode: err.code || 'PROCESSING_ERROR',
  });
  if (!isFinal) return;

  const message = USER_MESSAGES[err.code] || DEFAULT_MESSAGE;
  // No upsert: a deleted resume must not get its record back. Completed results are kept.
  if (err.code === 'RESUME_NOT_FOUND') {
    await purgeResume({ userId: job.data.userId || job.data.candidateId, resumeId: job.data.resumeId });
  } else if (job.name !== 'JOB_ANALYZE') {
    // Matching may have started the resume analysis itself.
    await ResumeAnalysis.findOneAndUpdate(
      {
        userId: job.data.userId || job.data.candidateId,
        resumeId: job.data.resumeId,
        parserVersion: PARSER_VERSION,
        processingStatus: { $ne: 'COMPLETED' },
      },
      { processingStatus: 'FAILED', processingError: message }
    );
  }
  if (job.name === 'JOB_ANALYZE') {
    await JobAnalysis.findOneAndUpdate(
      { jobId: job.data.jobId, jobContentHash: job.data.jobContentHash, parserVersion: PARSER_VERSION },
      { analysisStatus: 'FAILED', processingError: message }
    );
  }
}

function getAIQueue() {
  if (!aiQueue) {
    aiQueue = new Queue(QUEUE_NAME, {
      connection: getBullConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        // Finished ids must be free again so the same work can be re-run. History is in AIProcessingJob.
        removeOnComplete: true,
        removeOnFail: true,
      },
    });
  }
  return aiQueue;
}

function startAIWorker() {
  if (aiWorker || process.env.NODE_ENV === 'test') return aiWorker;

  // BullMQ reconnects by itself, so this is safe while Redis is still starting.
  aiWorker = new Worker(
    QUEUE_NAME,
    async (job) => {
      if (job.name === 'RESUME_PARSE') return processResumeJob(job.data);
      if (job.name === 'JOB_ANALYZE') return processJobAnalysis(job.data);
      if (job.name === 'MATCH_EVALUATE') return processMatchJob(job.data);
      throw new Error(`Unknown AI job type: ${job.name}`);
    },
    { connection: getBullConnection(), concurrency: 2 }
  );

  aiWorker.on('failed', (job, err) => {
    onJobFailed(job, err).catch((e) => logger.error(`Could not record AI failure: ${e.message}`));
  });
  aiWorker.on('error', (err) => logger.error(`AI worker error: ${err.message}`));

  return aiWorker;
}

async function stopAIQueue() {
  if (aiWorker) await aiWorker.close();
  if (aiQueue) await aiQueue.close();
}

module.exports = {
  QUEUE_NAME,
  getAIQueue,
  startAIWorker,
  stopAIQueue,
  processResumeJob,
  processJobAnalysis,
  processMatchJob,
  onJobFailed,
};
