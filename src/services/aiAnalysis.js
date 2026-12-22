/**
 * Derived AI data for resumes and jobs: building it, checking it is current, deleting it.
 *
 * A resume is identified by (userId, resumeId, source):
 *   saved        resumeId is a resume on the candidate's profile
 *   application  resumeId is the application id, i.e. the exact file that was submitted
 */
const crypto = require('crypto');
const User = require('../models/User');
const Application = require('../models/Application');
const Job = require('../models/Job');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const JobAnalysis = require('../models/JobAnalysis');
const JobMatch = require('../models/JobMatch');
const FileDeletion = require('../models/FileDeletion');
const logger = require('../utils/logger');
const upload = require('../middleware/upload');
const cloudinary = require('../config/cloudinary');
const { parseResumeViaAI, parseJobViaAI } = require('./aiClient');
const { PARSER_VERSION, SCORE_VERSION, TAXONOMY_VERSION } = require('../config/aiVersions');

const processingError = (code, message) => Object.assign(new Error(message), { code });

const jobContentHash = (job) =>
  crypto
    .createHash('sha256')
    .update(
      JSON.stringify([
        job.title,
        job.description,
        [...(job.requirements || [])],
        [...(job.skills || [])],
        job.jobType,
        job.experienceLevel,
      ])
    )
    .digest('hex');

const isCurrentAnalysis = (analysis) =>
  Boolean(
    analysis &&
      (analysis.processingStatus || analysis.analysisStatus) === 'COMPLETED' &&
      analysis.parserVersion === PARSER_VERSION &&
      analysis.taxonomyVersion === TAXONOMY_VERSION
  );

const isCurrentMatch = (match, job) =>
  Boolean(
    match &&
      match.scoreVersion === SCORE_VERSION &&
      match.taxonomyVersion === TAXONOMY_VERSION &&
      match.jobContentHash === jobContentHash(job)
  );

async function findResumeFile({ userId, resumeId, source }) {
  if (source === 'application') {
    const application = await Application.findOne({ _id: resumeId, candidate: userId }).select(
      '+resumePublicId'
    );
    return (
      application && {
        filename: 'resume.pdf',
        publicId: application.resumePublicId,
      }
    );
  }
  const user = await User.findById(userId).select('+resumes.publicId');
  return user?.resumes?.id(resumeId) || null;
}

async function fetchStoredFile(publicId) {
  const response = await fetch(upload.getSignedResumeUrl(publicId), { signal: AbortSignal.timeout(15000) });
  if (!response.ok) {
    throw processingError('STORAGE_ERROR', `Failed to fetch resume from storage (${response.status}).`);
  }
  return Buffer.from(await response.arrayBuffer());
}

/** One of the person's own saved PDFs. */
async function downloadResume({ userId, resumeId }) {
  const resume = await findResumeFile({ userId, resumeId, source: 'saved' });
  if (!resume?.publicId) throw processingError('RESUME_NOT_FOUND', 'Resume not found.');
  return fetchStoredFile(resume.publicId);
}

async function analyzeResume({ userId, resumeId, source = 'saved' }) {
  const key = { userId, resumeId, parserVersion: PARSER_VERSION };
  const resume = await findResumeFile({ userId, resumeId, source });
  if (!resume?.publicId) throw processingError('RESUME_NOT_FOUND', 'Resume not found for processing.');

  await ResumeAnalysis.findOneAndUpdate(
    key,
    { processingStatus: 'PROCESSING', processingError: null, source },
    { upsert: true, returnDocument: 'after' }
  );

  const buffer = await fetchStoredFile(resume.publicId);

  const result = await parseResumeViaAI({
    filename: resume.filename || 'resume.pdf',
    content_base64: buffer.toString('base64'),
  });
  const parsed = result.parsed_resume;

  const idsWithEvidence = (sections) =>
    parsed.skill_profile
      .filter((s) => s.evidence.some((e) => sections.includes(e.section)))
      .map((s) => s.id);

  const analysis = await ResumeAnalysis.findOneAndUpdate(
    key,
    {
      source,
      processingStatus: 'COMPLETED',
      taxonomyVersion: TAXONOMY_VERSION,
      extractedData: parsed,
      extractionMetadata: { warnings: result.warnings || [] },
      skillIds: parsed.skill_profile.map((s) => s.id),
      demonstratedSkillIds: idsWithEvidence(['experience', 'project']),
      projectSkillIds: idsWithEvidence(['project']),
      processingError: null,
    },
    { upsert: true, returnDocument: 'after' }
  );

  // The candidate may have deleted the resume while it was being processed.
  if (!(await findResumeFile({ userId, resumeId, source }))) {
    await purgeResume({ userId, resumeId });
    throw processingError('RESUME_NOT_FOUND', 'Resume was deleted during processing.');
  }
  return { analysis, filename: resume.filename };
}

async function ensureResumeAnalysis({ userId, resumeId, source = 'saved' }) {
  const existing = await ResumeAnalysis.findOne({
    userId,
    resumeId,
    parserVersion: PARSER_VERSION,
    processingStatus: 'COMPLETED',
  });
  if (isCurrentAnalysis(existing)) return existing;
  return (await analyzeResume({ userId, resumeId, source })).analysis;
}

async function ensureJobAnalysis(job) {
  const key = { jobId: job._id, jobContentHash: jobContentHash(job), parserVersion: PARSER_VERSION };
  const existing = await JobAnalysis.findOne({ ...key, analysisStatus: 'COMPLETED' });
  if (isCurrentAnalysis(existing)) return existing;

  const { parsed_job: parsed } = await parseJobViaAI({
    title: job.title,
    description: job.description,
    requirements: job.requirements || [],
    skills: job.skills || [],
    job_type: job.jobType,
    experience_level: job.experienceLevel,
  });

  const ids = (requirements) => [...new Set(requirements.flatMap((r) => r.options))];
  const analysis = await JobAnalysis.findOneAndUpdate(
    key,
    {
      analysisStatus: 'COMPLETED',
      taxonomyVersion: TAXONOMY_VERSION,
      parsedRequirements: parsed,
      skillIds: ids(parsed.requirements),
      requiredSkillIds: ids(parsed.requirements.filter((r) => r.kind === 'required')),
      processingError: null,
    },
    { upsert: true, returnDocument: 'after' }
  );

  // The job may have been deleted while it was being analyzed.
  if (!(await Job.exists({ _id: job._id }))) {
    await purgeJob(job._id);
    throw processingError('JOB_NOT_FOUND', 'Job was deleted during processing.');
  }
  // Results for earlier wording are never read again. Older parser versions are kept for rollback.
  await JobAnalysis.deleteMany({
    jobId: job._id, parserVersion: PARSER_VERSION, _id: { $ne: analysis._id }, updatedAt: { $lt: analysis.updatedAt },
  });
  return analysis;
}

const isFileInUse = async (publicId) =>
  Boolean(
    (await Application.exists({ resumePublicId: publicId })) || (await User.exists({ 'resumes.publicId': publicId }))
  );

/** Delete a stored file unless a saved resume or an application still points to it. */
async function releaseResumeFile(publicId) {
  if (publicId && !(await isFileInUse(publicId))) await upload.deleteResumeFromStorage(publicId);
}

/** Try again to delete files whose deletion failed, the longest waiting first. */
async function retryFileDeletions() {
  // Each attempt would fail at once. The records stay until storage is configured again.
  if (!cloudinary.isStorageConfigured()) return;
  for (const { publicId } of await FileDeletion.find().sort('updatedAt').limit(100)) {
    try {
      if (!(await isFileInUse(publicId))) await upload.destroyStoredFile(publicId);
      await FileDeletion.deleteOne({ publicId });
    } catch (err) {
      logger.warn(`Stored file still not deleted: ${err?.http_code || err?.message || 'no answer'}`);
      await FileDeletion.add(publicId);
    }
  }
}

/** Remove everything derived from a resume. */
async function purgeResume({ userId, resumeId }) {
  await Promise.all([
    ResumeAnalysis.deleteMany({ userId, resumeId }),
    JobMatch.deleteMany({ candidateId: userId, resumeId }),
  ]);
}

async function purgeJob(jobId) {
  await Promise.all([JobAnalysis.deleteMany({ jobId }), JobMatch.deleteMany({ jobId })]);
}

module.exports = {
  jobContentHash,
  isCurrentAnalysis,
  isCurrentMatch,
  analyzeResume,
  downloadResume,
  ensureResumeAnalysis,
  ensureJobAnalysis,
  purgeResume,
  purgeJob,
  releaseResumeFile,
  retryFileDeletions,
};
