/** The ATS check from upload to report. Requirements: see aiPipeline.test.js. The AI service runs without a language model. */
const { connect, disconnect } = require('./setup');
const startStorage = require('./storage');
const { api, candidate, company, clearLimits } = require('./factories');
const { seedDemo } = require('../../scripts/seed-demo');
const mongoose = require('mongoose');
const AuditEvent = require('../../src/models/AuditEvent');

const JOB = 'Backend Engineer\nRequirements\n- Node.js\n- MongoDB\n- Kubernetes\nNice to have\n- GraphQL';
let storage, pdf, demo, demoResume;
const asDemo = (method, path) => api(method, path).set('Authorization', `Bearer ${demo}`);

beforeAll(async () => {
  process.env.DEMO_MODE = 'true';
  await connect();
  storage = await startStorage({ port: 15099 });
  await seedDemo();
  demo = (await api('post', '/auth/demo').send({ role: 'candidate' })).body.data.token;
  demoResume = (await asDemo('get', '/candidates/resumes')).body.data.resumes[0]._id;
  const { downloadResume } = require('../../src/services/aiAnalysis');
  const { userId } = require('../../src/utils/jwt').verifyToken(demo);
  pdf = await downloadResume({ userId, resumeId: demoResume });
});
afterAll(async () => {
  delete process.env.DEMO_MODE;
  await disconnect();
  await storage.close();
});
beforeEach(clearLimits);

const everything = async () => {
  const collections = await mongoose.connection.db.collections();
  return Object.fromEntries(await Promise.all(collections.map(async (c) => [c.collectionName, await c.countDocuments()])));
};

test('an uploaded file is scored, and nothing of it is kept', async () => {
  const user = await candidate();
  const before = await everything();
  const files = storage.files.size;
  const res = await api('post', '/ai/ats', user).field('jobDescription', JOB).attach('resume', pdf, { filename: 'me.pdf', contentType: 'application/pdf' });
  expect(res.status).toBe(200);
  const { report } = res.body.data;
  expect(report.status).toBe('scored');
  expect(report.job_title).toBe('Backend Engineer');
  expect(report.keywords.find((k) => k.label === 'Kubernetes').status).toBe('missing');
  expect(await everything()).toEqual(before);
  expect(storage.files.size).toBe(files);
});

test('a saved resume gives the same score as its file, also in the demo', async () => {
  const saved = await asDemo('post', '/ai/ats').send({ jobDescription: JOB, resumeId: demoResume });
  const uploaded = await asDemo('post', '/ai/ats').field('jobDescription', JOB).attach('resume', pdf, { filename: 'me.pdf', contentType: 'application/pdf' });
  expect([saved.status, uploaded.status]).toEqual([200, 200]);
  expect(saved.body.data.report).toEqual(uploaded.body.data.report);
});

test('only a candidate, only their own resume, only usable input', async () => {
  const user = await candidate();
  const { user: recruiter } = await company();
  const send = (body, who = user) => api('post', '/ai/ats', who).send(body);
  const file = (buffer, contentType = 'application/pdf') =>
    api('post', '/ai/ats', user).field('jobDescription', JOB).attach('resume', buffer, { filename: 'x.pdf', contentType });

  expect((await api('post', '/ai/ats').send({ jobDescription: JOB })).status).toBe(401);
  expect((await send({ jobDescription: JOB, resumeId: demoResume }, recruiter)).status).toBe(403);
  expect((await send({ jobDescription: JOB, resumeId: demoResume })).status).toBe(404); // Someone else's.
  expect((await send({ jobDescription: 'Too short', resumeId: demoResume })).status).toBe(400);
  expect((await send({ jobDescription: 'x'.repeat(15001), resumeId: demoResume })).status).toBe(400);
  expect((await send({ jobDescription: { $gt: '' }, resumeId: { $gt: '' } })).status).toBe(400);
  expect((await send({ jobDescription: JOB })).status).toBe(400);
  expect((await file(Buffer.from('<html>'))).status).toBe(400);
  expect((await file(pdf, 'text/html')).status).toBe(400);
  const broken = await file(Buffer.from('%PDF-1.4 nothing here'));
  expect(broken.status).toBe(422);
  expect(broken.body.message).toMatch(/could not be opened/);
});

test('advice needs consent each time, and the consent is recorded', async () => {
  const user = await candidate();
  const ask = (consent) =>
    api('post', '/ai/ats/advice', user).field('jobDescription', JOB).field('consent', consent).attach('resume', pdf, { filename: 'me.pdf', contentType: 'application/pdf' });
  const purpose = { action: 'language_model_consent', 'metadata.purpose': 'ats_advice' };
  expect((await ask('false')).status).toBe(400);
  expect(await AuditEvent.countDocuments(purpose)).toBe(0);
  const res = await ask('true');
  expect(res.status).toBe(200);
  expect(res.body.data.advice).toMatchObject({ status: 'skipped', reason: 'no_language_model' });
  expect(await AuditEvent.countDocuments(purpose)).toBe(1);
});

test('advice is limited per person', async () => {
  const user = await candidate();
  const statuses = [];
  for (let i = 0; i < 9; i += 1) statuses.push((await api('post', '/ai/ats/advice', user).send({})).status);
  expect(statuses.slice(0, 8)).toEqual(Array(8).fill(400));
  expect(statuses[8]).toBe(429);
});
