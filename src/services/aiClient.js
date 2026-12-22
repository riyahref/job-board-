const crypto = require('crypto');
const AppError = require('../utils/AppError');
const { currentRequestId } = require('../utils/requestContext');
const { PARSER_VERSION, SCORE_VERSION, TAXONOMY_VERSION } = require('../config/aiVersions');

// A trailing slash would make every path start with "//", which the AI service does not route.
const AI_SERVICE_URL = (process.env.AI_SERVICE_URL || 'http://localhost:8000').replace(/\/+$/, '');
// The example value is for development only; production does not start without a secret of its own.
const AI_INTERNAL_SECRET =
  process.env.AI_INTERNAL_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-internal-secret');
const AI_TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_SECONDS || 15) * 1000;

async function callAIService(path, body, correlationId = currentRequestId() || crypto.randomUUID()) {
  let response;
  try {
    response = await fetch(`${AI_SERVICE_URL}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Secret': AI_INTERNAL_SECRET,
        'X-Correlation-Id': correlationId,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
  } catch (cause) {
    const err = new Error('AI service unreachable.', { cause });
    err.code = 'AI_UNAVAILABLE';
    throw err;
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Validation errors echo the submitted input, which can be resume text, so only known messages pass through.
    const err = new Error(payload?.detail?.message || `AI service error (${response.status})`);
    err.upstreamStatus = response.status;
    err.code = payload?.detail?.code || 'AI_SERVICE_ERROR';
    throw err;
  }
  return payload;
}

/** Run an AI call inside a request; any AI failure becomes a 503 the user can act on. */
exports.forRequest = async (call) => {
  try {
    return await call();
  } catch (err) {
    if (err.isOperational || typeof err.code !== 'string') throw err;
    throw new AppError('This AI feature is temporarily unavailable. Please try again shortly.', 503);
  }
};

/** A mixed deployment must not store or combine results from different versions. */
const post = (path, versionsOf) => async (payload, correlationId) => {
  const result = await callAIService(path, payload, correlationId);
  const { taxonomy, parser = PARSER_VERSION, score = SCORE_VERSION } = versionsOf(result);
  if (taxonomy !== TAXONOMY_VERSION || parser !== PARSER_VERSION || score !== SCORE_VERSION) {
    throw Object.assign(new Error('The API and AI service versions do not match.'), { code: 'AI_VERSION_MISMATCH' });
  }
  return result;
};

exports.parseResumeViaAI = post('/api/v1/resumes/parse', ({ parsed_resume: { source_metadata: m } }) => ({
  taxonomy: m.taxonomy_version, parser: m.parser_version,
}));
exports.parseJobViaAI = post('/api/v1/jobs/parse', ({ parsed_job: p }) => ({
  taxonomy: p.taxonomy_version, parser: p.parser_version,
}));
exports.evaluateMatchViaAI = post('/api/v1/matching/evaluate', ({ match: m }) => ({
  taxonomy: m.taxonomy_version, score: m.score_version,
}));
exports.recommendJobsViaAI = post('/api/v1/matching/recommend', (r) => ({
  taxonomy: r.taxonomy_version, score: r.score_version,
}));
exports.explainFitViaAI = (payload) => callAIService('/api/v1/matching/explain', payload);
exports.analyzeAtsViaAI = post('/api/v1/ats/analyze', (r) => ({ taxonomy: r.report.taxonomy_version }));
exports.adviseAtsViaAI = (payload) => callAIService('/api/v1/ats/advise', payload);
exports.analyzeGapViaAI = post('/api/v1/gap/analyze', (r) => ({ taxonomy: r.analysis.taxonomy_version }));
exports.understandQueryViaAI = post('/api/v1/search/understand', (r) => ({
  taxonomy: r.understanding.taxonomy_version,
}));
exports.rankViaAI = post('/api/v1/search/rank', (r) => ({ taxonomy: r.taxonomy_version }));
exports.listRolesViaAI = () => callAIService('/api/v1/gap/roles');

// ─── Readiness ────────────────────────────────────────────
// /api/readyz is public, so the answer is kept for a while: callers cannot make the API call the AI service at will.
const PROBE_TIMEOUT_MS = 5000;
const PROBE_CACHE_MS = 15000;
let probe = null; // { at, promise }

/** One authenticated round trip, so a wrong address and a wrong secret both show. Uses no language model. */
async function probeAIService() {
  let response;
  try {
    response = await fetch(`${AI_SERVICE_URL}/api/v1/gap/roles`, {
      headers: { 'X-Internal-Secret': AI_INTERNAL_SECRET },
      signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
    });
  } catch {
    // Also a free AI service that is still waking up; the next check after that finds it.
    return 'unreachable';
  }
  if (response.ok) return 'ready';
  if (response.status === 401 || response.status === 403) return 'unauthorized';
  return 'error';
}

/** 'ready', 'unreachable', 'unauthorized' (AI_INTERNAL_SECRET differs) or 'error'. Never throws. */
exports.checkAIService = (now = Date.now()) => {
  if (!probe || now - probe.at >= PROBE_CACHE_MS) {
    probe = { at: now, promise: probeAIService().catch(() => 'error') };
  }
  return probe.promise;
};
exports.resetAIServiceCheck = () => { probe = null; };
