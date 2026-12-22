const User = require('../models/User');
const Job = require('../models/Job');
const Application = require('../models/Application');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const JobAnalysis = require('../models/JobAnalysis');
const JobMatch = require('../models/JobMatch');
const AIProcessingJob = require('../models/AIProcessingJob');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { recordAudit } = require('../utils/audit');
const { isInFlight, enqueueResume, enqueueJobAnalysis, enqueueMatch } = require('../services/aiJobs');
const {
  jobContentHash,
  isCurrentAnalysis,
  isCurrentMatch,
  ensureJobAnalysis,
} = require('../services/aiAnalysis');
const { forRequest, analyzeGapViaAI, explainFitViaAI, listRolesViaAI, recommendJobsViaAI } = require('../services/aiClient');
const { PARSER_VERSION, TAXONOMY_VERSION } = require('../config/aiVersions');

const RECOMMEND_BATCH = 100; // Most jobs the AI service accepts at once.
const MAX_CONSIDERED = 1000;
const MAX_RECOMMENDED = 10;

const ownsJob = (job, user) => user.role === 'admin' || job.postedBy?.toString() === user.userId;

/** The requested saved resume, or the default one. */
const pickResume = (user, resumeId) =>
  resumeId
    ? user?.resumes?.id(resumeId)
    : user?.resumes?.find((r) => r.isDefault) || user?.resumes?.[0];

const withFreshness = (match, job) => ({
  ...(match.toObject ? match.toObject() : match),
  isOutdated: !job || !isCurrentMatch(match, job),
});

exports.processResume = catchAsync(async (req, res, next) => {
  const { resumeId } = req.params;
  const userId = req.user.userId;

  const user = await User.findById(userId).select('resumes');
  const resume = user?.resumes?.id(resumeId);
  if (!resume) {
    return next(new AppError('Resume not found.', 404));
  }

  const existing = await ResumeAnalysis.findOne({ userId, resumeId, parserVersion: PARSER_VERSION });
  if (existing && isInFlight(existing.processingStatus, existing.updatedAt)) {
    return sendSuccess(res, { analysis: existing, message: 'Resume processing already in progress.' }, 202);
  }

  const { analysis, job } = await enqueueResume({ userId, resumeId, requestedBy: userId });
  if (!job) return sendSuccess(res, { analysis, job });

  await recordAudit({
    actor: userId,
    action: 'ai_resume_process_queued',
    targetType: 'user',
    targetId: userId,
    metadata: { resumeId },
  });

  sendSuccess(res, { analysis, job }, 202);
});

exports.getResumeStatus = catchAsync(async (req, res, next) => {
  const analysis = await ResumeAnalysis.findOne({
    userId: req.user.userId,
    resumeId: req.params.resumeId,
  })
    .sort('-createdAt')
    .select('resumeId processingStatus parserVersion processingError updatedAt');

  if (!analysis) {
    return next(new AppError('Resume analysis not found.', 404));
  }

  sendSuccess(res, { status: analysis });
});

exports.getResumeAnalysis = catchAsync(async (req, res, next) => {
  const analysis = await ResumeAnalysis.findOne({
    userId: req.user.userId,
    resumeId: req.params.resumeId,
  }).sort('-createdAt');

  if (!analysis) {
    return next(new AppError('Resume analysis not found.', 404));
  }

  sendSuccess(res, {
    analysis: {
      ...analysis.toObject(),
      isOutdated: analysis.processingStatus === 'COMPLETED' && !isCurrentAnalysis(analysis),
    },
  });
});

exports.analyzeJob = catchAsync(async (req, res, next) => {
  const { jobId } = req.params;
  const job = await Job.findById(jobId);
  if (!job) {
    return next(new AppError('Job not found.', 404));
  }
  if (!ownsJob(job, req.user)) {
    return next(new AppError('You are not authorized to analyze this job.', 403));
  }

  const existing = await JobAnalysis.findOne({
    jobId,
    jobContentHash: jobContentHash(job),
    parserVersion: PARSER_VERSION,
  });
  if (isCurrentAnalysis(existing)) {
    return sendSuccess(res, { analysis: existing });
  }
  if (existing && isInFlight(existing.analysisStatus, existing.updatedAt)) {
    return sendSuccess(res, { analysis: existing }, 202);
  }

  const { analysis, job: record } = await enqueueJobAnalysis(job, req.user.userId);
  sendSuccess(res, { analysis, job: record }, 202);
});

exports.getJobAnalysis = catchAsync(async (req, res, next) => {
  const job = await Job.findById(req.params.jobId);
  // Drafts look like missing jobs to everyone else.
  if (!job || (job.status === 'draft' && !ownsJob(job, req.user))) {
    return next(new AppError('Job analysis not found.', 404));
  }
  const analysis = await JobAnalysis.findOne({ jobId: req.params.jobId }).sort('-createdAt');
  if (!analysis) {
    return next(new AppError('Job analysis not found.', 404));
  }
  // A language model's reading, and why it failed, are for the people who manage the job.
  const body = analysis.toObject();
  if (!ownsJob(job, req.user) && body.parsedRequirements) delete body.parsedRequirements.llm_review;
  sendSuccess(res, { analysis: body });
});

exports.getProcessingJob = catchAsync(async (req, res, next) => {
  const record = await AIProcessingJob.findById(req.params.jobRecordId);
  const mine = record?.requestedBy?.some((id) => id.toString() === req.user.userId);
  if (!record || (!mine && req.user.role !== 'admin')) {
    return next(new AppError('Processing job not found.', 404));
  }
  sendSuccess(res, {
    job: { _id: record._id, jobType: record.jobType, status: record.status, updatedAt: record.updatedAt },
  });
});

/**
 * Candidates compare one of their saved resumes with an open job.
 * Recruiters evaluate an application: its job and the resume submitted with it, nothing else.
 */
exports.requestMatch = catchAsync(async (req, res, next) => {
  const { jobId, resumeId, applicationId } = req.body;
  let target;
  let job;

  if (req.user.role === 'candidate') {
    if (!jobId) {
      return next(new AppError('jobId is required.', 400));
    }
    const user = await User.findById(req.user.userId).select('resumes');
    const resume = pickResume(user, resumeId);
    if (!resume) {
      return next(new AppError('No valid resume found for matching.', 404));
    }
    job = await Job.findById(jobId);
    if (!job || job.status !== 'active') {
      return next(new AppError('Job not found.', 404));
    }
    target = { candidateId: req.user.userId, resumeId: resume._id.toString(), source: 'saved' };
  } else {
    if (!applicationId) {
      return next(new AppError('applicationId is required for recruiter match evaluation.', 400));
    }
    const application = await Application.findById(applicationId).select('+resumePublicId').populate('company', 'user');
    if (!application) {
      return next(new AppError('Application not found.', 404));
    }
    const isOwner = application.company?.user?.toString() === req.user.userId;
    if (!isOwner && req.user.role !== 'admin') {
      return next(new AppError('You are not authorized to evaluate this application.', 403));
    }
    if (!application.resumePublicId) {
      return next(new AppError('No resume file is attached to this application.', 404));
    }
    if (jobId && jobId !== application.job.toString()) {
      return next(new AppError('This application is for a different job.', 400));
    }
    job = await Job.findById(application.job);
    if (!job) {
      return next(new AppError('Job not found.', 404));
    }
    target = {
      candidateId: application.candidate.toString(),
      resumeId: application._id.toString(),
      source: 'application',
      applicationId: application._id.toString(),
    };
  }

  const existing = await JobMatch.findOne({
    candidateId: target.candidateId,
    resumeId: target.resumeId,
    jobId: job._id,
  }).sort('-updatedAt');
  if (isCurrentMatch(existing, job)) {
    return sendSuccess(res, { match: withFreshness(existing, job) });
  }

  const record = await enqueueMatch({ ...target, job, requestedBy: req.user.userId });
  sendSuccess(res, { job: record, status: 'QUEUED' }, 202);
});

exports.getMatchById = catchAsync(async (req, res, next) => {
  const match = await JobMatch.findById(req.params.matchId);
  if (!match) {
    return next(new AppError('Match evaluation not found.', 404));
  }

  const isCandidate = match.candidateId.toString() === req.user.userId;
  let isAuthorizedRecruiter = false;
  // Recruiters may only see evaluations of the submitted resume, for the job it was submitted to.
  if (match.applicationId && match.resumeId?.toString() === match.applicationId.toString()) {
    const app = await Application.findById(match.applicationId).populate('company', 'user');
    isAuthorizedRecruiter =
      app?.company?.user?.toString() === req.user.userId &&
      app.job.toString() === match.jobId.toString();
  }

  if (!isCandidate && !isAuthorizedRecruiter && req.user.role !== 'admin') {
    return next(new AppError('You are not authorized to view this match evaluation.', 403));
  }

  sendSuccess(res, { match: withFreshness(match, await Job.findById(match.jobId)) });
});

exports.getApplicationMatch = catchAsync(async (req, res, next) => {
  const application = await Application.findById(req.params.applicationId).populate('company', 'user');
  if (!application) {
    return next(new AppError('Application not found.', 404));
  }

  const isCandidate = application.candidate.toString() === req.user.userId;
  const isOwner = application.company?.user?.toString() === req.user.userId;
  if (!isCandidate && !isOwner && req.user.role !== 'admin') {
    return next(new AppError('You are not authorized to view this application match.', 403));
  }

  const match = await JobMatch.findOne({
    candidateId: application.candidate,
    resumeId: application._id,
    jobId: application.job,
  }).sort('-updatedAt');

  if (!match) {
    return next(new AppError('No AI compatibility evaluation found for this application yet.', 404));
  }

  sendSuccess(res, { match: withFreshness(match, await Job.findById(application.job)) });
});

exports.listRoles = catchAsync(async (req, res) => {
  const { roles, notice, llm_available: llmAvailable } = await forRequest(() => listRolesViaAI());
  sendSuccess(res, { roles, notice, llmAvailable: Boolean(llmAvailable) });
});

/** Consent has to be the value true, sent with this one request. Nothing remembers it. */
const requireConsent = (req) => {
  if (req.body?.consent !== true) {
    throw new AppError('Agree to the use of the language model first.', 400);
  }
};

/** The gap between one of the candidate's resumes and a job or role. Computed on request and not stored. */
async function analyzeCareerGap({ userId, jobId, role, resumeId, consent = false }) {
  const isText = (value) => value === undefined || typeof value === 'string';
  if (Boolean(jobId) === Boolean(role) || ![jobId, role, resumeId].every(isText)) {
    throw new AppError('Choose either a job or a target role.', 400);
  }

  const user = await User.findById(userId).select('resumes');
  const resume = pickResume(user, resumeId);
  if (!resume) {
    throw new AppError('Upload a resume first.', 404);
  }
  const analysis = await ResumeAnalysis.findOne({
    userId,
    resumeId: resume._id,
    parserVersion: PARSER_VERSION,
    processingStatus: 'COMPLETED',
  });
  if (!isCurrentAnalysis(analysis)) {
    throw new AppError('Analyze this resume before running a gap analysis.', 409);
  }

  let job = null;
  if (jobId) {
    job = await Job.findById(jobId);
    if (!job || job.status !== 'active') {
      throw new AppError('Job not found.', 404);
    }
  }

  const result = await forRequest(async () =>
    analyzeGapViaAI({
      parsed_resume: analysis.extractedData,
      ...(job
        ? { parsed_job: (await ensureJobAnalysis(job)).parsedRequirements }
        : { role_id: role.slice(0, 80) }),
      external_processing_consent: consent,
    }).catch((err) => {
      throw err.code === 'UNKNOWN_ROLE' ? new AppError('Unknown target role.', 404) : err;
    })
  );
  return { resumeId: resume._id, analysis: result.analysis };
}

exports.getCareerGap = catchAsync(async (req, res) => {
  const { jobId, role, resumeId } = req.query;
  sendSuccess(res, await analyzeCareerGap({ userId: req.user.userId, jobId, role, resumeId }));
});

const consentRecord = (req, targetType, targetId, purpose) =>
  recordAudit({ actor: req.user.userId, action: 'language_model_consent', targetType, targetId, metadata: { purpose } });

/** The same gaps, with advice worded by a language model. It receives the target title and skill names only. */
exports.requestCareerAdvice = catchAsync(async (req, res) => {
  requireConsent(req);
  const { jobId, role, resumeId } = req.body;
  await consentRecord(req, 'user', req.user.userId, 'career_advice');
  const { analysis } = await analyzeCareerGap({ userId: req.user.userId, jobId, role, resumeId, consent: true });
  sendSuccess(res, { advice: analysis.llm_advice || { status: 'skipped', reason: 'no_language_model', steps: [] } });
});

/** Why a candidate's own resume suits a job or not, in sentences. The score does not change and nothing is stored. */
exports.explainMatch = catchAsync(async (req, res, next) => {
  requireConsent(req);
  const match = await JobMatch.findOne({ _id: req.params.matchId, candidateId: req.user.userId });
  const job = match && (await Job.findById(match.jobId));
  if (!match || !job || (job.status === 'draft' && !ownsJob(job, req.user))) {
    return next(new AppError('Match evaluation not found.', 404));
  }
  if (!isCurrentMatch(match, job)) {
    return next(new AppError('The job has changed since this estimate. Evaluate again first.', 409));
  }
  await consentRecord(req, 'job', job._id, 'match_explanation');
  const { explanation } = await forRequest(() =>
    explainFitViaAI({
      job_title: job.title,
      // The quotes from the resume stay here.
      requirements: match.requirements.map((r) => ({ ...r, evidence: [], note: null })),
      external_processing_consent: true,
    })
  );
  sendSuccess(res, { explanation });
});

/**
 * Open jobs that suit the candidate's resume, scored exactly like a single match evaluation.
 * Computed on request and not stored. Only the candidate sees it.
 */
exports.getRecommendedJobs = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('resumes');
  const resume = pickResume(user);
  if (!resume) {
    return next(new AppError('Upload a resume first.', 404));
  }
  const analysis = await ResumeAnalysis.findOne({
    userId: req.user.userId,
    resumeId: resume._id,
    parserVersion: PARSER_VERSION,
    processingStatus: 'COMPLETED',
  });
  if (!isCurrentAnalysis(analysis)) {
    return next(new AppError('Analyze your default resume to get recommendations.', 409));
  }

  const applied = await Application.find({ candidate: req.user.userId }).distinct('job');
  const jobs = await Job.find({ status: 'active', applicationDeadline: { $gt: new Date() }, _id: { $nin: applied } })
    .sort('-createdAt -_id')
    .limit(MAX_CONSIDERED + 1)
    .populate('company', 'name logoUrl location isVerified isDemo');
  const truncated = jobs.length > MAX_CONSIDERED;
  if (truncated) jobs.pop();
  const jobById = new Map(jobs.map((job) => [job._id.toString(), job]));

  const analyses = await JobAnalysis.find({
    jobId: { $in: jobs.map((job) => job._id) },
    analysisStatus: 'COMPLETED',
    parserVersion: PARSER_VERSION,
    taxonomyVersion: TAXONOMY_VERSION,
  })
    .select('jobId jobContentHash parsedRequirements')
    .lean();
  const documents = analyses
    .filter((a) => jobContentHash(jobById.get(a.jobId.toString())) === a.jobContentHash)
    .map((a) => ({ ref: a.jobId.toString(), parsed_job: a.parsedRequirements }));

  const results = [];
  for (let i = 0; i < documents.length; i += RECOMMEND_BATCH) {
    const batch = documents.slice(i, i + RECOMMEND_BATCH);
    const response = await forRequest(() =>
      recommendJobsViaAI({ parsed_resume: analysis.extractedData, jobs: batch, limit: MAX_RECOMMENDED })
    );
    results.push(...response.results);
  }
  results.sort((a, b) => b.overall_score - a.overall_score || (a.ref < b.ref ? 1 : -1));

  sendSuccess(res, {
    resumeId: resume._id,
    recommendations: results.slice(0, MAX_RECOMMENDED).map((r) => ({
      job: jobById.get(r.ref).toPublic(),
      overallScore: r.overall_score,
      confidence: r.confidence,
      matched: r.matched,
      missing: r.missing,
      explanation: r.explanation,
    })),
    considered: documents.length,
    // Jobs still waiting for analysis, and any beyond the limit.
    notConsidered: jobs.length - documents.length,
    truncated,
    notice: 'Based on the skills found in your default resume. It is an estimate, not a prediction of being hired.',
  });
});
