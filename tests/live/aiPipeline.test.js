/**
 * Runs the real app and worker against a real MongoDB, Redis and AI service.
 *
 *   LIVE_MONGO_URI=mongodb://127.0.0.1:27117/hirelens_live_test LIVE_REDIS_PORT=6479 \
 *   LIVE_AI_URL=http://127.0.0.1:18000 npm run test:live
 *
 * The database is dropped, so it must be local and its name must end in "_live_test".
 */
const { connect, disconnect } = require('./setup');
const http = require('http');
const request = require('supertest');
const makePdf = require('../../scripts/demo/pdf');
const app = require('../../src/app');
const redis = require('../../src/config/redis');
const { startAIWorker } = require('../../src/queues/aiQueue');
const { signToken } = require('../../src/utils/jwt');
const { PARSER_VERSION, TAXONOMY_VERSION } = require('../../src/config/aiVersions');
const { jobContentHash } = require('../../src/services/aiAnalysis');
const { queueMissingAnalyses } = require('../../src/utils/cronJobs');
const { reindex } = require('../../src/services/reindex');
const Job = require('../../src/models/Job');
const User = require('../../src/models/User');
const Company = require('../../src/models/Company');
const ResumeAnalysis = require('../../src/models/ResumeAnalysis');
const JobAnalysis = require('../../src/models/JobAnalysis');
const JobMatch = require('../../src/models/JobMatch');
const AuditEvent = require('../../src/models/AuditEvent');
const AIProcessingJob = require('../../src/models/AIProcessingJob');

const RESUMES = {
  backend: `Asha Rao
asha@example.com
EXPERIENCE
Senior Backend Engineer, Orbit Pay
Mar 2021 - Present
- Built FastAPI services on PostgreSQL, write to asha@example.com
- Streamed order events through Kafka
SKILLS
Python, FastAPI, PostgreSQL, Kafka, Docker`,
  frontend: `Ben Okafor
EXPERIENCE
Frontend Developer, Brightside
Jan 2020 - Dec 2023
- Built a design system in React and TypeScript
SKILLS
React, TypeScript, CSS`,
  other: `Chen Li
PROJECTS
Queue Lab
- RabbitMQ consumers in Python with a microservices layout
SKILLS
Python, RabbitMQ, Go`,
};

const auth = (user) => `Bearer ${signToken(user._id.toString(), user.role)}`;
const api = (method, path, user) => {
  const r = request(app)[method](`/api/v1${path}`);
  return user ? r.set('Authorization', auth(user)) : r;
};
async function until(check, label) {
  for (let i = 0; i < 100; i += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out waiting for ${label}`);
}
const analysed = (resumeId, status = 'COMPLETED') =>
  until(() => ResumeAnalysis.findOne({ resumeId, processingStatus: status }), `resume ${status}`);

let files;
let fileUrl;
const people = {};
const jobs = {};

async function makeCandidate(key, fields = {}) {
  const user = await User.create({
    name: `${key} person`, email: `${key}@test.com`, password: 'password123', role: 'candidate',
    resumes: [{ filename: `${key}.pdf`, url: `${fileUrl}/${key}`, publicId: key, isDefault: true }],
    resumeUrl: `${fileUrl}/${key}`,
    ...fields,
  });
  people[key] = user;
  return user;
}
async function makeCompany(key, isVerified) {
  const user = await User.create({ name: `${key} owner`, email: `${key}@test.com`, password: 'password123', role: 'company' });
  await Company.create({
    user: user._id, name: key, description: 'A company used in live tests.', industry: 'Technology', isVerified,
  });
  people[key] = user;
}
const jobBody = (fields) => ({
  title: 'Backend Engineer',
  description: 'Help us run payments for small shops. You will own services from design to production.',
  requirements: ['3+ years of experience', 'Python', 'PostgreSQL', 'Kafka or RabbitMQ', 'Kubernetes is a plus'],
  jobType: 'full-time', experienceLevel: 'mid',
  applicationDeadline: new Date(Date.now() + 864e5 * 30).toISOString(),
  ...fields,
});

beforeAll(async () => {
  // Stands in for Cloudinary at the address given in ./setup. Files are only read through signed links.
  files = http.createServer((req, res) => {
    const name = new URL(req.url, 'http://x').searchParams.get('public_id');
    if (name === 'broken') return res.end('%PDF-1.4 broken');
    if (!RESUMES[name]) return res.writeHead(404).end();
    return res.end(makePdf(RESUMES[name]));
  });
  await new Promise((r) => files.listen(15099, '127.0.0.1', r));
  fileUrl = `http://127.0.0.1:${files.address().port}`;

  await connect();
  startAIWorker();

  await makeCandidate('backend');
  await makeCandidate('frontend');
  await makeCandidate('other');
  await makeCompany('acme', true);
  await makeCompany('rival', true);
  await makeCompany('newco', false);
});

beforeEach(async () => {
  const keys = await redis.keys('rl:*');
  if (keys.length) await redis.del(...keys);
});

afterAll(async () => {
  await disconnect();
  files.close();
});

describe('resume analysis', () => {
  test('runs through the real queue and can be run again', async () => {
    const id = people.backend.resumes[0]._id;
    for (let run = 1; run <= 2; run += 1) {
      const res = await api('post', `/ai/resumes/${id}/process`, people.backend);
      expect(res.status).toBe(202);
      await until(async () => (await AIProcessingJob.findById(res.body.data.job._id)).status === 'COMPLETED', 'record');
      expect((await AIProcessingJob.findById(res.body.data.job._id)).attemptCount).toBe(run);
      const again = await api('post', `/ai/resumes/${id}/process`, people.backend);
      expect([again.status, again.body.data.job]).toEqual([200, null]); // current, so nothing to do
      await ResumeAnalysis.updateOne({ resumeId: id }, { taxonomyVersion: 'old' });
    }
    await ResumeAnalysis.updateOne({ resumeId: id }, { taxonomyVersion: TAXONOMY_VERSION });
    const { body } = await api('get', `/ai/resumes/${id}/analysis`, people.backend);
    expect(body.data.analysis.skillIds).toEqual(expect.arrayContaining(['python', 'fastapi', 'kafka', 'postgresql']));
    expect(body.data.analysis.demonstratedSkillIds).not.toContain('docker');
    expect(body.data.analysis.isOutdated).toBe(false);
  });

  test('a broken file fails once with a readable message', async () => {
    const user = await makeCandidate('broken');
    const res = await api('post', `/ai/resumes/${user.resumes[0]._id}/process`, user);
    const analysis = await analysed(user.resumes[0]._id, 'FAILED');
    expect(analysis.processingError).toMatch(/could not be read/);
    const record = await until(() => AIProcessingJob.findOne({ _id: res.body.data.job._id, status: 'FAILED' }), 'failure');
    expect(record.attemptCount).toBe(1);
  });

  test('another user cannot read an analysis or a processing record', async () => {
    const id = people.backend.resumes[0]._id;
    expect((await api('get', `/ai/resumes/${id}/analysis`, people.frontend)).status).toBe(404);
    const record = await AIProcessingJob.findOne({ entityId: id.toString() });
    expect((await api('get', `/ai/processing/${record._id}`, people.frontend)).status).toBe(404);
    expect((await api('get', `/ai/processing/${record._id}`, people.backend)).status).toBe(200);
  });
});

describe('jobs', () => {
  test('creating a job analyzes it', async () => {
    const res = await api('post', '/jobs', people.acme).send(jobBody());
    expect(res.status).toBe(201);
    jobs.backend = res.body.data.job._id;
    const analysis = await until(() => JobAnalysis.findOne({ jobId: jobs.backend, analysisStatus: 'COMPLETED' }), 'job');
    expect(analysis.requiredSkillIds).toEqual(expect.arrayContaining(['python', 'postgresql', 'kafka', 'rabbitmq']));
    expect(analysis.requiredSkillIds).not.toContain('kubernetes');
  });

  test("a language model's review reaches the job's owner only", async () => {
    const review = { status: 'failed', reason: 'auth', provider: 'groq', model: 'm', skills: [], rejected_count: 0 };
    await JobAnalysis.updateOne({ jobId: jobs.backend }, { $set: { 'parsedRequirements.llm_review': review } });
    const owner = await api('get', `/ai/jobs/${jobs.backend}/analysis`, people.acme);
    expect(owner.body.data.analysis.parsedRequirements.llm_review).toEqual(review);
    for (const user of [people.backend, people.rival]) {
      const other = await api('get', `/ai/jobs/${jobs.backend}/analysis`, user);
      expect(other.status).toBe(200);
      expect(other.body.data.analysis.parsedRequirements.requirements.length).toBeGreaterThan(0);
      expect(other.body.data.analysis.parsedRequirements).not.toHaveProperty('llm_review');
    }
    await JobAnalysis.updateOne({ jobId: jobs.backend }, { $unset: { 'parsedRequirements.llm_review': 1 } });
  });

  test('a draft analysis is visible to its owner only', async () => {
    const res = await api('post', '/jobs', people.rival).send(jobBody({ title: 'Secret role', status: 'draft' }));
    const { _id } = res.body.data.job;
    await until(() => JobAnalysis.findOne({ jobId: _id, analysisStatus: 'COMPLETED' }), 'draft');
    expect((await api('get', `/ai/jobs/${_id}/analysis`, people.rival)).status).toBe(200);
    expect((await api('get', `/ai/jobs/${_id}/analysis`, people.acme)).status).toBe(404);
    expect((await api('post', '/ai/matches', people.backend).send({ jobId: _id })).status).toBe(404);
  });

  test('smart search understands related wording and never returns drafts', async () => {
    const res = await api('get', `/jobs/smart-search?q=${encodeURIComponent('message brokers with python')}`);
    expect(res.body.data.mode).toBe('concept');
    expect(res.body.data.results.map((r) => r.job.title)).toEqual(['Backend Engineer']);
    // No skill is named here, so the text decides, by meaning or by the word itself.
    const plain = await api('get', '/jobs/smart-search?q=payments');
    expect(['meaning', 'keyword']).toContain(plain.body.data.mode);
    expect(plain.body.data.results.map((r) => r.job.title)).toEqual(['Backend Engineer']);
    const nothing = await api('get', `/jobs/smart-search?q=${encodeURIComponent('chef in a restaurant')}`);
    expect(nothing.body.data.results).toEqual([]);
    const filtered = await api('get', `/jobs/smart-search?q=${encodeURIComponent('full-time jobs')}`);
    expect(filtered.body.data.results).toHaveLength(await Job.countDocuments({ status: 'active', jobType: 'full-time' }));
    expect((await api('get', '/jobs/smart-search?q=')).status).toBe(400);
  });
});

describe('matching', () => {
  const matchFor = (user) =>
    until(async () => (await JobMatch.findOne({ candidateId: user._id, jobId: jobs.backend })), 'match');

  test('a candidate gets an explained score that refreshes when the job changes', async () => {
    const ask = () => api('post', '/ai/matches', people.backend).send({ jobId: jobs.backend });
    expect((await ask()).status).toBe(202);
    const first = await matchFor(people.backend);
    expect(first.overallScore).toBeGreaterThan(70);
    expect(first.requirements.find((r) => r.label === 'Python').evidence.length).toBeGreaterThan(0);
    expect((await ask()).status).toBe(200);

    await api('patch', `/jobs/${jobs.backend}`, people.acme).send({
      requirements: ['3+ years of experience', 'Python', 'PostgreSQL', 'Kafka or RabbitMQ', 'Terraform', 'Kubernetes is a plus'],
    });
    expect((await ask()).status).toBe(202);
    const second = await until(async () => {
      const m = await JobMatch.findById(first._id);
      return m.jobContentHash !== first.jobContentHash && m;
    }, 'new score');
    expect(second.overallScore).toBeLessThan(first.overallScore);
    expect(second.skillGaps).toContain('terraform');
  });

  test('a recruiter evaluates the submitted resume, and only for that job', async () => {
    const applied = await api('post', `/applications/job/${jobs.backend}`, people.backend)
      .send({ resumeId: people.backend.resumes[0]._id });
    const id = (applied.body.data?.application || {})._id;
    expect(applied.status).toBe(201);
    people.applicationId = id;
    await analysed(id);

    const other = (await api('post', '/jobs', people.acme).send(jobBody({ title: 'Other role' }))).body.data.job._id;
    expect((await api('post', '/ai/matches', people.acme).send({ applicationId: id, jobId: other })).status).toBe(400);
    expect((await api('post', '/ai/matches', people.rival).send({ applicationId: id })).status).toBe(403);

    expect((await api('post', '/ai/matches', people.acme).send({ applicationId: id })).status).toBe(202);
    const res = await until(async () => {
      const r = await api('get', `/ai/applications/${id}/match`, people.acme);
      return r.status === 200 && r;
    }, 'application match');
    expect(res.body.data.match.resumeId).toBe(id);
    expect(res.body.data.match.isOutdated).toBe(false);
    expect((await api('get', `/ai/applications/${id}/match`, people.rival)).status).toBe(403);
    expect((await api('get', `/ai/matches/${res.body.data.match._id}`, people.rival)).status).toBe(403);
  });

  test("a candidate cannot attach a score to someone else's application", async () => {
    const res = await api('post', '/ai/matches', people.frontend)
      .send({ jobId: jobs.backend, applicationId: people.applicationId });
    expect(res.status).toBe(202);
    const match = await matchFor(people.frontend);
    expect(match.applicationId).toBeNull();
    expect((await api('get', `/ai/matches/${match._id}`, people.acme)).status).toBe(403);
  });

  test('a language model is asked only with consent, by the person the match belongs to', async () => {
    const match = await matchFor(people.backend);
    const explain = (user, body) => api('post', `/ai/matches/${match._id}/explanation`, user).send(body);
    const advice = (user, body) => api('post', '/ai/career-advice', user).send(body);
    for (const consent of [undefined, false, 'true', 1]) {
      expect((await explain(people.backend, { consent })).status).toBe(400);
      expect((await advice(people.backend, { consent, role: 'backend-developer' })).status).toBe(400);
    }
    expect(await AuditEvent.countDocuments({ action: 'language_model_consent' })).toBe(0);
    expect((await explain(people.frontend, { consent: true })).status).toBe(404);
    expect((await explain(people.acme, { consent: true })).status).toBe(403);

    // The AI service of this test has no language model and says so.
    const mine = await explain(people.backend, { consent: true });
    expect(mine.body.data.explanation).toMatchObject({ status: 'skipped', reason: 'no_language_model', points: [] });
    const plan = await advice(people.backend, { consent: true, role: 'backend-developer' });
    expect(plan.body.data.advice).toMatchObject({ status: 'skipped', steps: [] });
    expect((await advice(people.backend, { consent: true, role: { $ne: 1 } })).status).toBe(400);
    expect(await AuditEvent.countDocuments({ action: 'language_model_consent' })).toBe(3);
    expect((await api('get', '/ai/roles', people.backend)).body.data.llmAvailable).toBe(false);
  });

  test('career gap works for a job and a role, and needs an analyzed resume', async () => {
    const job = await api('get', `/ai/career-gap?jobId=${jobs.backend}`, people.backend);
    expect(job.body.data.analysis.gaps.map((g) => g.skill)).toContain('Terraform');
    const role = await api('get', '/ai/career-gap?role=backend-developer', people.backend);
    expect(role.body.data.analysis.target.notice).toMatch(/not statistics/);
    expect((await api('get', '/ai/career-gap?role=astronaut', people.backend)).status).toBe(404);
    expect((await api('get', '/ai/career-gap?role=backend-developer', people.other)).status).toBe(409);
    expect((await api('get', '/ai/career-gap?role=backend-developer', people.acme)).status).toBe(403);
    expect((await api('get', '/ai/roles', people.backend)).body.data.roles).toHaveLength(9);
  });
});

describe('talent search', () => {
  const QUERY = 'Find candidates who have built backend APIs using Python and have experience with distributed systems.';
  const search = (who, body = {}) => api('post', '/talent/search', people[who]).send({ query: QUERY, ...body });
  const names = (res) => res.body.data.candidates.map((c) => c.name);

  test('only company accounts may search', async () => {
    expect((await search('backend')).status).toBe(403);
    expect((await api('post', '/talent/search').send({ query: 'x' })).status).toBe(401);
    expect((await search('acme', { query: '' })).status).toBe(400);
  });

  test('a company sees its own applicants; other companies do not', async () => {
    const mine = await search('acme');
    expect(names(mine)).toEqual(['backend person']);
    const [card] = mine.body.data.candidates;
    expect(card.relationship).toBe('applicant');
    expect(card.applications[0].jobTitle).toBe('Backend Engineer');
    const text = JSON.stringify(mine.body);
    expect(card.requirements.some((r) => r.evidence.length)).toBe(true);
    expect(text).not.toContain('asha@example.com');
    expect(text).not.toContain(fileUrl);

    const theirs = await search('rival');
    expect(names(theirs)).toEqual([]);
    expect(theirs.body.meta.total).toBe(0);
  });

  test('opting in exposes skills only, to verified companies only, until opting out', async () => {
    const toggle = (isDiscoverable) => api('patch', '/candidates/discoverability', people.other).send({ isDiscoverable });
    expect((await toggle('yes')).status).toBe(400);
    expect((await toggle(true)).status).toBe(200);
    await analysed(people.other.resumes[0]._id);

    const res = await search('rival');
    expect(names(res)).toEqual(['other person']);
    const [card] = res.body.data.candidates;
    expect(card).toMatchObject({ relationship: 'discoverable', applications: [] });
    expect(card.requirements.flatMap((r) => r.evidence)).toEqual([]);
    expect(Object.keys(card).sort()).toEqual(['applications', 'headline', 'name', 'relationship', 'relevance', 'requirements']);
    expect(JSON.stringify(res.body)).not.toContain('other@test.com');
    expect(names(await search('newco'))).toEqual([]);

    await User.updateOne({ _id: people.other._id }, { isActive: false });
    expect(names(await search('rival'))).toEqual([]);
    await User.updateOne({ _id: people.other._id }, { isActive: true });

    await toggle(false);
    expect(names(await search('rival'))).toEqual([]);
  });

  test("job requirements can be used as the search, but only the company's own", async () => {
    expect(names(await search('acme', { query: '', jobId: jobs.backend }))).toEqual(['backend person']);
    expect((await search('rival', { query: '', jobId: jobs.backend })).status).toBe(404);
  });
});

describe('deletion and reindexing', () => {
  test('the API queues a job that was never analyzed, within its limit, and leaves recent failures alone', async () => {
    const copy = await Job.findOne({ status: 'active' }).select('-_id').lean();
    const [a, b] = await Job.insertMany([1, 2].map((n) => ({ ...copy, title: `Never analyzed ${n}` })));
    expect(await reindex({ apply: false, limit: 1, patient: true })).toMatchObject({ jobs: 1 });
    await JobAnalysis.create({
      jobId: b._id, jobContentHash: jobContentHash(b), parserVersion: PARSER_VERSION, analysisStatus: 'FAILED',
    });
    expect(await reindex({ apply: false, patient: true })).toMatchObject({ jobs: 1 });
    expect(await reindex({ apply: false })).toMatchObject({ jobs: 2 });
    await queueMissingAnalyses();
    await until(() => JobAnalysis.exists({ jobId: a._id, analysisStatus: 'COMPLETED' }), 'missing analysis');
    await Job.deleteMany({ _id: { $in: [a._id, b._id] } });
    await JobAnalysis.deleteMany({ jobId: { $in: [a._id, b._id] } });
  });

  test('reindex finds nothing to do when everything is current, and repairs old results', async () => {
    expect(await reindex({ apply: false })).toEqual({ jobs: 0, applications: 0, savedResumes: 0 });
    await ResumeAnalysis.updateOne({ resumeId: people.applicationId }, { taxonomyVersion: 'old' });
    expect((await reindex({ apply: true })).applications).toBe(1);
    await until(async () => (await ResumeAnalysis.findOne({ resumeId: people.applicationId })).taxonomyVersion !== 'old', 'reindex');
  });

  test('withdrawing and deleting a resume removes everything derived from them', async () => {
    expect((await api('delete', `/applications/${people.applicationId}/withdraw`, people.backend)).status).toBe(204);
    expect(await ResumeAnalysis.countDocuments({ resumeId: people.applicationId })).toBe(0);
    expect(await JobMatch.countDocuments({ resumeId: people.applicationId })).toBe(0);

    const id = people.backend.resumes[0]._id;
    expect((await api('delete', `/candidates/resumes/${id}`, people.backend)).status).toBe(204);
    expect(await ResumeAnalysis.countDocuments({ userId: people.backend._id })).toBe(0);
    expect(await JobMatch.countDocuments({ candidateId: people.backend._id })).toBe(0);
  });
});
