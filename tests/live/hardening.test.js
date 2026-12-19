/**
 * Phase 4.9: failure, race and privacy cases. Same requirements as aiPipeline.test.js.
 * The worker is not started: each case drives the exact interleaving it is about.
 */
const { connect, disconnect } = require('./setup');
const request = require('supertest');
const app = require('../../src/app');
const redis = require('../../src/config/redis');
const upload = require('../../src/middleware/upload');
const { getAIQueue } = require('../../src/queues/aiQueue');
const { signToken } = require('../../src/utils/jwt');
const aiAnalysis = require('../../src/services/aiAnalysis');
const { PARSER_VERSION, TAXONOMY_VERSION } = require('../../src/config/aiVersions');
const User = require('../../src/models/User');
const Company = require('../../src/models/Company');
const Job = require('../../src/models/Job');
const Application = require('../../src/models/Application');
const ResumeAnalysis = require('../../src/models/ResumeAnalysis');
const JobAnalysis = require('../../src/models/JobAnalysis');

const oid = () => new (require('mongoose').Types.ObjectId)();
let n = 0;
const api = (method, path, user) => {
  const r = request(app)[method](`/api/v1${path}`);
  return user ? r.set('Authorization', `Bearer ${signToken(user._id.toString(), user.role)}`) : r;
};
const candidate = (fields = {}) => {
  n += 1;
  return User.create({
    name: `Candidate ${n}`, email: `c${n}@test.com`, password: 'password123', role: 'candidate',
    resumes: [{ filename: 'r.pdf', url: 'http://127.0.0.1:1/r', publicId: `file-${n}`, isDefault: true }],
    ...fields,
  });
};
const company = async (fields = {}) => {
  n += 1;
  const user = await User.create({ name: `Owner ${n}`, email: `o${n}@test.com`, password: 'password123', role: 'company' });
  const doc = await Company.create({
    user: user._id, name: `Company ${n}`, description: 'A company used in live tests.', industry: 'Technology',
    isVerified: true, ...fields,
  });
  return { user, doc };
};
const job = ({ user, doc }, fields = {}) =>
  Job.create({
    company: doc._id, postedBy: user._id, title: 'Backend Engineer',
    description: 'Help us run payments for small shops, from design to production, with a small team.',
    requirements: ['Python', 'PostgreSQL'], jobType: 'full-time', experienceLevel: 'mid',
    applicationDeadline: new Date(Date.now() + 864e5 * 30), ...fields,
  });
const application = (person, theJob, fields = {}) =>
  Application.create({
    job: theJob._id, candidate: person._id, company: theJob.company, resumeUrl: 'http://127.0.0.1:1/r',
    resumePublicId: person.resumes[0].publicId, ...fields,
  });
const analysis = (userId, resumeId, skillIds, fields = {}) =>
  ResumeAnalysis.create({
    userId, resumeId, processingStatus: 'COMPLETED', parserVersion: PARSER_VERSION, taxonomyVersion: TAXONOMY_VERSION,
    skillIds, demonstratedSkillIds: skillIds, extractedData: { skill_profile: [], experience: [] }, ...fields,
  });
const search = (user, body) => api('post', '/talent/search', user).send(body);

beforeAll(connect);
afterAll(disconnect);
beforeEach(async () => {
  const keys = await redis.keys('rl:*');
  if (keys.length) await redis.del(...keys);
});
afterEach(() => jest.restoreAllMocks());

describe('deletion races', () => {
  test('work that finishes while an application is being withdrawn leaves nothing behind', async () => {
    const person = await candidate();
    const app1 = await application(person, await job(await company()));
    const remove = Application.findByIdAndDelete.bind(Application);
    jest.spyOn(Application, 'findByIdAndDelete').mockImplementationOnce(async (id) => {
      await analysis(person._id, app1._id, ['python']); // the worker's last write lands here
      return remove(id);
    });
    expect((await api('delete', `/applications/${app1._id}/withdraw`, person)).status).toBe(204);
    expect(await ResumeAnalysis.countDocuments({ resumeId: app1._id })).toBe(0);
  });

  test('work that finishes while a saved resume is being deleted leaves nothing behind', async () => {
    const person = await candidate();
    const id = person.resumes[0]._id;
    const save = User.prototype.save;
    jest.spyOn(User.prototype, 'save').mockImplementationOnce(async function (...args) {
      await analysis(person._id, id, ['python']);
      return save.apply(this, args);
    });
    expect((await api('delete', `/candidates/resumes/${id}`, person)).status).toBe(204);
    expect(await ResumeAnalysis.countDocuments({ resumeId: id })).toBe(0);
  });

  test('analyzing a job that was deleted meanwhile leaves nothing behind', async () => {
    const owner = await company();
    const loaded = await job(owner);
    expect((await api('delete', `/jobs/${loaded._id}`, owner.user)).status).toBe(204);
    await aiAnalysis.ensureJobAnalysis(loaded).catch(() => {});
    expect(await JobAnalysis.countDocuments({ jobId: loaded._id })).toBe(0);
  });
});

describe('stored files', () => {
  test('deleting a saved resume keeps the file a submitted application still uses', async () => {
    const destroy = jest.spyOn(upload, 'deleteResumeFromStorage').mockResolvedValue();
    const person = await candidate();
    const app1 = await application(person, await job(await company()));
    await api('delete', `/candidates/resumes/${person.resumes[0]._id}`, person);
    expect(destroy).not.toHaveBeenCalled();
    await api('delete', `/applications/${app1._id}/withdraw`, person);
    expect(destroy).toHaveBeenCalledWith(person.resumes[0].publicId);
  });

  test('withdrawing keeps a file that is still a saved resume', async () => {
    const destroy = jest.spyOn(upload, 'deleteResumeFromStorage').mockResolvedValue();
    const person = await candidate();
    const app1 = await application(person, await job(await company()));
    await api('delete', `/applications/${app1._id}/withdraw`, person);
    expect(destroy).not.toHaveBeenCalled();
  });
});

describe('queue unavailable', () => {
  const breakQueue = () => jest.spyOn(getAIQueue(), 'add').mockRejectedValue(new Error('redis down'));

  test('asking again does not throw away a good resume analysis', async () => {
    const person = await candidate();
    const id = person.resumes[0]._id;
    await analysis(person._id, id, ['python']);
    breakQueue();
    await api('post', `/ai/resumes/${id}/process`, person);
    expect((await ResumeAnalysis.findOne({ resumeId: id })).processingStatus).toBe('COMPLETED');
  });

  test('changing only the status of a job keeps it searchable', async () => {
    const owner = await company();
    const doc = await job(owner);
    await aiAnalysis.ensureJobAnalysis(doc);
    breakQueue();
    expect((await api('patch', `/jobs/${doc._id}`, owner.user).send({ status: 'active' })).status).toBe(200);
    await new Promise((r) => setTimeout(r, 300));
    expect((await JobAnalysis.findOne({ jobId: doc._id })).analysisStatus).toBe('COMPLETED');
  });
});

describe('job analysis', () => {
  test('undoing an edit shows the analysis of the current text', async () => {
    const owner = await company();
    const doc = await job(owner);
    await aiAnalysis.ensureJobAnalysis(doc);
    doc.requirements = ['Terraform'];
    await doc.save();
    await aiAnalysis.ensureJobAnalysis(doc);
    doc.requirements = ['Python', 'PostgreSQL'];
    await doc.save();
    await aiAnalysis.ensureJobAnalysis(doc);
    const { body } = await api('get', `/ai/jobs/${doc._id}/analysis`, owner.user);
    expect(body.data.analysis.skillIds).toContain('python');
  });
});

describe('who may search and read', () => {
  const pool = async () => {
    const person = await candidate({ talentDiscovery: { isDiscoverable: true, consentedAt: new Date() } });
    await analysis(person._id, person.resumes[0]._id, ['python']);
  };

  test('a deactivated recruiter is locked out at once', async () => {
    const { user } = await company();
    await User.updateOne({ _id: user._id }, { isActive: false });
    expect((await search(user, { query: 'python' })).status).toBe(401);
  });

  test('the owner of a deleted company cannot search for people', async () => {
    await pool();
    const { user } = await company({ isDeleted: true, deletedAt: new Date() });
    expect((await search(user, { query: 'python' })).status).toBe(403);
  });

  test('draft jobs are not public', async () => {
    const owner = await company();
    const draft = await job(owner, { status: 'draft', title: 'Secret role' });
    expect((await api('get', `/jobs/${draft._id}`)).status).toBe(404);
    expect(JSON.stringify((await api('get', `/jobs/company/${owner.doc._id}`)).body)).not.toContain('Secret role');
    expect(JSON.stringify((await api('get', '/jobs/my/posted', owner.user)).body)).toContain('Secret role');
  });

  test('one account cannot run unlimited talent searches', async () => {
    const { user } = await company();
    let last;
    for (let i = 0; i < 61; i += 1) last = await search(user, { query: 'python' });
    expect(last.status).toBe(429);
  });
});

describe('search completeness', () => {
  test('applicants whose resume could not be searched are counted', async () => {
    const owner = await company();
    const theJob = await job(owner);
    const readable = await candidate();
    const unreadable = await candidate();
    await analysis(readable._id, (await application(readable, theJob))._id, ['python']);
    const failed = await application(unreadable, theJob);
    await ResumeAnalysis.create({ userId: unreadable._id, resumeId: failed._id, processingStatus: 'FAILED' });
    const { body } = await search(owner.user, { query: 'python', scope: 'applicants' });
    expect(body.meta).toMatchObject({ total: 1, notSearchable: 1 });
  });

  test('the best match is found even when 600 newer resumes exist', async () => {
    const owner = await company();
    const theJob = await job(owner);
    const best = await candidate({ name: 'Best Match' });
    await analysis(best._id, (await application(best, theJob))._id, ['python', 'kafka']);
    const others = Array.from({ length: 600 }, (_, i) => ({
      _id: oid(), name: `Other ${i}`, email: `x${i}@test.com`, password: 'password123', role: 'candidate', isActive: true,
    }));
    await User.insertMany(others);
    const apps = others.map((u) => ({
      _id: oid(), job: theJob._id, candidate: u._id, company: owner.doc._id, resumeUrl: 'http://127.0.0.1:1/r',
    }));
    await Application.insertMany(apps);
    await ResumeAnalysis.insertMany(apps.map((a) => ({
      userId: a.candidate, resumeId: a._id, processingStatus: 'COMPLETED', parserVersion: PARSER_VERSION,
      taxonomyVersion: TAXONOMY_VERSION, skillIds: ['css'], demonstratedSkillIds: ['css'], extractedData: { experience: [] },
    })));
    const { body } = await search(owner.user, { query: 'Python and Kafka' });
    expect(body.data.candidates[0]?.name).toBe('Best Match');
    expect(body.meta.truncated).toBe(false);
  });
});

describe('mixed versions', () => {
  test('a search answered by an AI service with another taxonomy is refused', async () => {
    const { user } = await company();
    const real = global.fetch;
    jest.spyOn(global, 'fetch').mockImplementation(async (url, options) => {
      const res = await real(url, options);
      if (!String(url).includes('/search/understand')) return res;
      const body = await res.json();
      body.understanding.taxonomy_version = '1999.1.1';
      return new global.Response(JSON.stringify(body), { status: 200 });
    });
    expect((await search(user, { query: 'python' })).status).toBe(503);
  });
});
