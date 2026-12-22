const User = require('../models/User');
const Job = require('../models/Job');
const Company = require('../models/Company');
const Application = require('../models/Application');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const JobAnalysis = require('../models/JobAnalysis');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const { sendSuccess } = require('../utils/response');
const { recordAudit } = require('../utils/audit');
const { jobContentHash, ensureJobAnalysis } = require('../services/aiAnalysis');
const { forRequest, understandQueryViaAI, rankViaAI } = require('../services/aiClient');
const { PARSER_VERSION, TAXONOMY_VERSION } = require('../config/aiVersions');

const BATCH = 500; // Most documents the AI service accepts at once.
const MAX_RANKED = 5000;
const MAX_QUERY = 300;

const summarize = (understanding) => ({
  requirements: understanding.requirements.map(({ label, kind }) => ({ label, kind })),
  filters: understanding.filters,
  textTerms: understanding.text_terms,
});

/** Relevance does not depend on the other documents, so batches can be ranked apart and merged. */
async function rankInBatches(request, documents) {
  const results = [];
  for (let i = 0; i < documents.length; i += BATCH) {
    results.push(...(await rankViaAI({ ...request, documents: documents.slice(i, i + BATCH) })).results);
  }
  return results.sort((a, b) => b.relevance - a.relevance || (a.ref < b.ref ? -1 : 1));
}

const pageOf = (items, page, limit) => items.slice((page - 1) * limit, page * limit);

// ─── Smart job search (public) ─────────────────────────────
const jobFilters = ({ is_remote: isRemote, job_type: jobType, experience_level: level }) => ({
  status: 'active',
  applicationDeadline: { $gt: new Date() },
  ...(isRemote ? { $or: [{ 'location.isRemote': true }, { jobType: 'remote' }] } : {}),
  ...(jobType ? { jobType } : {}),
  ...(level ? { experienceLevel: level } : {}),
});

const MAX_BY_MEANING = 500; // Newest jobs compared by meaning when no skill was named or found.

/** "Remote internships": the filters say everything, so there are no words left to rank by. */
const asksOnlyForFilters = (understanding) =>
  Boolean(understanding) &&
  !understanding.requirements.length &&
  !understanding.text_terms.length &&
  ['is_remote', 'job_type', 'experience_level'].some((key) => understanding.filters[key]);

/** The text a job is compared by. The AI service's evaluation builds the same one: `job_summary` in concept_search.py. */
const jobSummary = (job, parsed) =>
  `${job.title}. ${(parsed?.requirements || []).map((r) => r.label).join(', ')}. ${job.description}`.slice(0, 2000);

/** Jobs that name a searched skill. When there are none, the ones closest in meaning. */
async function searchJobs(query, understanding) {
  const bySkill = understanding.requirements.length ? await rankJobs(query, understanding, true) : [];
  return bySkill.length ? bySkill : rankJobs(query, { ...understanding, requirements: [] }, false);
}

async function rankJobs(query, understanding, bySkill) {
  const openJobs = await Job.find(jobFilters(understanding.filters)).distinct('_id');
  const analyses = await JobAnalysis.find({
    jobId: { $in: openJobs },
    analysisStatus: 'COMPLETED',
    parserVersion: PARSER_VERSION,
    taxonomyVersion: TAXONOMY_VERSION,
    ...(bySkill ? { skillIds: { $in: understanding.expanded_skill_ids } } : {}),
  })
    .select('jobId jobContentHash skillIds requiredSkillIds parsedRequirements.requirements.label')
    .sort('-updatedAt')
    .limit(bySkill ? MAX_RANKED : MAX_BY_MEANING)
    .lean();

  const jobs = await Job.find({
    _id: { $in: analyses.map((a) => a.jobId) },
    status: 'active',
  })
    .populate('company', 'name logoUrl location isVerified isDemo');
  const jobById = new Map(jobs.map((job) => [job._id.toString(), job]));

  // An edited job keeps its older analyses; only the one for its current text counts.
  const documents = analyses
    .filter((a) => {
      const job = jobById.get(a.jobId.toString());
      return job && jobContentHash(job) === a.jobContentHash;
    })
    .map((a) => ({
      ref: a.jobId.toString(),
      skills: a.skillIds,
      demonstrated: a.requiredSkillIds,
      text: jobById.get(a.jobId.toString()).title,
      summary: jobSummary(jobById.get(a.jobId.toString()), a.parsedRequirements),
    }));
  if (!documents.length) return [];

  const results = await rankInBatches(
    {
      query,
      requirements: understanding.requirements,
      excluded_skills: understanding.excluded_skills,
      text_terms: understanding.text_terms,
    },
    documents
  );
  return results.map((r) => ({
    job: jobById.get(r.ref).toPublic(),
    relevance: r.relevance,
    byMeaning: r.by_meaning,
    matched: r.requirements
      .filter((q) => q.status !== 'missing')
      .map(({ label, status, via }) => ({ label, status, via })),
  }));
}

exports.smartJobSearch = catchAsync(async (req, res, next) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > MAX_QUERY) {
    return next(new AppError(`Enter a search of up to ${MAX_QUERY} characters.`, 400));
  }
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

  let understanding = null;
  let results = [];
  try {
    ({ understanding } = await understandQueryViaAI({ query }));
    if (!asksOnlyForFilters(understanding)) results = await searchJobs(query, understanding);
  } catch (err) {
    if (typeof err.code !== 'string') throw err; // Not an AI failure.
    logger.warn(`Smart job search fell back to keywords: ${err.message}`);
    understanding = null;
  }

  let mode = results[0]?.byMeaning ? 'meaning' : 'concept';
  if (!results.length) {
    mode = 'keyword';
    // Nothing suits in skill or meaning, so one shared word is no reason to show a job: every word has to be there.
    const named = (understanding?.requirements || []).map((r) => r.label.split(' / ')[0]);
    const words = [...named, ...(understanding?.text_terms || [])];
    const byText = !asksOnlyForFilters(understanding);
    const search = words.length ? words.map((w) => `"${w}"`).join(' ') : query;
    const jobs = await Job.find(
      { ...jobFilters(understanding?.filters || {}), ...(byText ? { $text: { $search: search } } : {}) },
      byText ? { score: { $meta: 'textScore' } } : {}
    )
      .sort(byText ? { score: { $meta: 'textScore' } } : '-createdAt')
      .limit(100)
      .populate('company', 'name logoUrl location isVerified isDemo');
    results = jobs.map((job) => ({ job: job.toPublic(), relevance: null, matched: [] }));
  }

  sendSuccess(
    res,
    {
      mode,
      understanding: understanding && summarize(understanding),
      results: pageOf(results, page, limit).map(({ byMeaning: _, ...result }) => result),
    },
    200,
    { total: results.length, page, limit, totalPages: Math.ceil(results.length / limit) }
  );
});

// ─── Talent search (company users) ─────────────────────────
/**
 * Everyone this company may search. This runs before any matching, so nobody
 * outside it can influence results, counts or ranking.
 */
async function findAuthorizedResumes(company, scope) {
  const entries = new Map(); // resume id -> { userId, application? }
  const applications = await Application.find({ company: company._id, status: { $ne: 'withdrawn' } })
    .select('candidate job status')
    .populate('job', 'title')
    .lean();
  const applicantIds = new Set(applications.map((a) => a.candidate.toString()));

  if (scope !== 'discoverable') {
    for (const application of applications) {
      entries.set(application._id.toString(), { userId: application.candidate.toString(), application });
    }
  }
  if (scope !== 'applicants' && company.isVerified) {
    const pool = await User.find({
      role: 'candidate',
      isActive: true,
      'talentDiscovery.isDiscoverable': true,
      // Anyone can open the demo recruiter's account, and invented people would mislead a real one.
      isDemo: company.isDemo ? true : { $ne: true },
      _id: { $nin: [...applicantIds] },
    })
      .select('resumes._id resumes.isDefault')
      .lean();
    for (const user of pool) {
      const resume = user.resumes?.find((r) => r.isDefault);
      if (resume) entries.set(resume._id.toString(), { userId: user._id.toString() });
    }
  }
  return entries;
}

exports.searchTalent = catchAsync(async (req, res, next) => {
  const { query, jobId, scope, demonstratedOnly, page, limit } = req.body;

  const company = await Company.findOne({ user: req.user.userId, isDeleted: { $ne: true } });
  if (!company) {
    return next(new AppError('Create a company profile before searching for talent.', 403));
  }

  let understanding = {
    requirements: [], excluded_skills: [], filters: {}, text_terms: [], project_focus: false,
  };
  if (query) {
    ({ understanding } = await forRequest(() => understandQueryViaAI({ query })));
  }
  let { requirements } = understanding;
  let minimumYears = understanding.filters.minimum_years;
  if (jobId) {
    const job = await Job.findById(jobId);
    if (!job || job.postedBy.toString() !== req.user.userId) {
      return next(new AppError('Job not found.', 404));
    }
    const parsed = (await forRequest(() => ensureJobAnalysis(job))).parsedRequirements;
    requirements = [...requirements, ...parsed.requirements].slice(0, 200);
    minimumYears = minimumYears ?? parsed.experience_requirements?.minimum_years;
  }

  const authorized = await findAuthorizedResumes(company, scope);
  const analyses = await ResumeAnalysis.find({
    resumeId: { $in: [...authorized.keys()] },
    processingStatus: 'COMPLETED',
    parserVersion: PARSER_VERSION,
    taxonomyVersion: TAXONOMY_VERSION,
  })
    .select(
      'userId resumeId skillIds demonstratedSkillIds projectSkillIds extractedData.experience.title ' +
        'extractedData.experience.start extractedData.experience.end extractedData.experience.is_current'
    )
    .sort('-updatedAt')
    .limit(MAX_RANKED + 1)
    .lean();
  const truncated = analyses.length > MAX_RANKED;
  if (truncated) analyses.pop();
  const documents = analyses
    .filter((a) => authorized.get(a.resumeId.toString())?.userId === a.userId.toString())
    .map((a) => {
      const experience = (a.extractedData?.experience || []).slice(0, 20);
      return {
        ref: a._id.toString(),
        skills: demonstratedOnly ? a.demonstratedSkillIds : a.skillIds,
        demonstrated: a.demonstratedSkillIds,
        project_skills: a.projectSkillIds,
        text: experience.map((e) => e.title).join('; ').slice(0, 400),
        experience: experience.map(({ start, end, is_current }) => ({ start, end, is_current })),
      };
    });

  const results = await forRequest(() =>
    rankInBatches(
      {
        requirements,
        excluded_skills: understanding.excluded_skills,
        text_terms: understanding.text_terms,
        project_focus: understanding.project_focus,
        minimum_years: minimumYears ?? null,
      },
      documents
    )
  );

  // One row per person, from their best-ranked resume; deactivated accounts are left out.
  const analysisById = new Map(analyses.map((a) => [a._id.toString(), a]));
  const people = new Map(
    (
      await User.find({
        _id: { $in: results.map((r) => analysisById.get(r.ref).userId) },
        isActive: true,
      })
        .select('name headline')
        .lean()
    ).map((u) => [u._id.toString(), u])
  );
  const rows = new Map();
  for (const result of results) {
    const analysis = analysisById.get(result.ref);
    const userId = analysis.userId.toString();
    if (!people.has(userId)) continue;
    const { application } = authorized.get(analysis.resumeId.toString());
    if (!rows.has(userId)) rows.set(userId, { result, analysis, applications: [] });
    if (application) rows.get(userId).applications.push(application);
  }

  const ranked = [...rows.entries()];
  const shown = pageOf(ranked, page, limit);
  const evidence = await loadEvidence(shown.map(([, row]) => row));

  const candidates = shown.map(([userId, { result, analysis, applications }]) => {
    const isApplicant = applications.length > 0;
    const person = people.get(userId);
    const profile = evidence.get(analysis._id.toString()) || new Map();
    return {
      relationship: isApplicant ? 'applicant' : 'discoverable',
      name: person.name,
      headline: person.headline || null,
      relevance: result.relevance,
      requirements: result.requirements.map((r) => ({
        label: r.label,
        kind: r.kind,
        status: r.status,
        via: r.via,
        demonstrated: r.demonstrated,
        // Quotes come from a resume that was sent to this company. Others show skills only.
        evidence: isApplicant
          ? r.via_ids.flatMap((id) => profile.get(id) || []).slice(0, 2)
          : [],
      })),
      applications: applications.map((a) => ({
        _id: a._id,
        status: a.status,
        jobId: a.job?._id || null,
        jobTitle: a.job?.title || 'Deleted job',
      })),
    };
  });

  await recordAudit({
    actor: req.user.userId,
    action: 'talent_search',
    targetType: 'company',
    targetId: company._id,
    metadata: { scope, jobId: jobId || null, results: ranked.length },
  });

  sendSuccess(
    res,
    {
      understanding: { ...summarize(understanding), requirements: requirements.map(({ label, kind }) => ({ label, kind })) },
      candidates,
      canSearchDiscoverable: Boolean(company.isVerified),
      notice: 'Relevance to this search only. It does not rate candidates and must not be used to reject anyone automatically.',
    },
    200,
    {
      total: ranked.length,
      page,
      limit,
      totalPages: Math.ceil(ranked.length / limit),
      truncated,
      // Resumes this company may search that have no current analysis: still waiting, or unreadable.
      notSearchable: truncated ? 0 : authorized.size - documents.length,
    }
  );
});

async function loadEvidence(rows) {
  const ids = rows.filter((r) => r.applications.length).map((r) => r.analysis._id);
  if (!ids.length) return new Map();
  const full = await ResumeAnalysis.find({ _id: { $in: ids } }).select('extractedData.skill_profile').lean();
  return new Map(
    full.map((a) => [
      a._id.toString(),
      new Map(
        a.extractedData.skill_profile.map((s) => [
          s.id,
          s.evidence.slice(0, 2).map(({ section, text, context }) => ({ section, text, context })),
        ])
      ),
    ])
  );
}
