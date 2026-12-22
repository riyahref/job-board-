/** The public demo: what the script creates, what visitors may do and how it is tidied. Requirements: see aiPipeline.test.js. */
const { connect, disconnect } = require('./setup');
const startStorage = require('./storage');
const { api, candidate, company, job, clearLimits } = require('./factories');
const { seedDemo, planned } = require('../../scripts/seed-demo');
const { tidyDemo } = require('../../src/services/demo');
const { startAIWorker } = require('../../src/queues/aiQueue');
const { queueMissingAnalyses } = require('../../src/utils/cronJobs');
const models = Object.fromEntries(
  ['Application', 'Company', 'Interview', 'Job', 'JobAnalysis', 'Notification', 'ResumeAnalysis', 'User'].map((m) => [m, require(`../../src/models/${m}`)])
);
const { Application, Company, Interview, Job, Notification, User } = models;

let storage;
const tokens = {};
const as = (role, method, path) => api(method, path).set('Authorization', `Bearer ${tokens[role]}`);
const enter = async (role) => {
  const res = await api('post', '/auth/demo').send({ role });
  tokens[role] = res.body.data?.token;
  return res;
};
const counts = async () =>
  Object.fromEntries(await Promise.all(Object.entries({ Application, Company, Interview, Job, Notification, User }).map(async ([k, m]) => [k, await m.countDocuments()])));

beforeAll(async () => {
  process.env.DEMO_MODE = 'true';
  await connect();
  storage = await startStorage({ port: 15099 });
  await seedDemo();
});
afterAll(async () => {
  delete process.env.DEMO_MODE;
  await disconnect();
  await storage.close();
});
beforeEach(async () => {
  await clearLimits();
  await enter('candidate');
  await enter('company');
});

test('repeating the script changes nothing, and never touches an account that is not its own', async () => {
  const before = await counts();
  expect(before).toMatchObject({ Company: planned().companies, Job: planned().jobs, Application: planned().applications, Interview: 2 });
  const files = [...storage.files.keys()].sort();
  expect(files).toHaveLength(planned().candidates);
  await seedDemo();
  expect(await counts()).toEqual(before);
  expect([...storage.files.keys()].sort()).toEqual(files);

  await User.updateOne({ email: 'arjun@demo.hirelens.invalid' }, { isDemo: false });
  await expect(seedDemo()).rejects.toThrow(/not part of the demo/);
  await User.updateOne({ email: 'arjun@demo.hirelens.invalid' }, { isDemo: true });
});

test('opens without a password, says that it is a demo, and only while it is switched on', async () => {
  const res = await enter('candidate');
  expect(res.status).toBe(200);
  expect(res.body.data.user).toMatchObject({ role: 'candidate', isDemo: true });
  expect(JSON.stringify(res.body)).not.toMatch(/password|publicId/);
  expect((await enter('admin')).status).toBe(400);

  process.env.DEMO_MODE = '';
  expect((await api('post', '/auth/demo').send({ role: 'candidate' })).status).toBe(404);
  expect((await as('company', 'get', '/auth/me')).status).toBe(401); // Sessions from before it was switched off.
  process.env.DEMO_MODE = 'true';
});

test('visitors cannot take over the account, add files or leave text for the next one', async () => {
  const [resume] = (await as('candidate', 'get', '/candidates/resumes')).body.data.resumes;
  const [application] = (await as('company', 'get', '/applications/company')).body.data.applications;
  const own = await Job.findOne({ title: 'Backend Engineer, Node.js' });
  const open = await Job.findOne({ title: 'Python Backend Developer' });
  const attempts = {
    password: as('candidate', 'patch', '/auth/password').send({ currentPassword: 'password123', newPassword: 'password456' }),
    account: as('candidate', 'delete', '/auth/account').send({ password: 'password123' }),
    profile: as('candidate', 'patch', '/candidates/profile').send({ bio: 'text' }),
    upload: as('candidate', 'post', '/candidates/resumes').attach('resume', Buffer.from('%PDF-1.4'), { filename: 'a.pdf', contentType: 'application/pdf' }),
    deleteResume: as('candidate', 'delete', `/candidates/resumes/${resume._id}`),
    discoverable: as('candidate', 'patch', '/candidates/discoverability').send({ isDiscoverable: true }),
    letter: as('candidate', 'post', `/applications/job/${open._id}`).send({ resumeId: resume._id, coverLetter: 'text' }),
    newJob: as('company', 'post', '/jobs').send({ title: 'text' }),
    editJob: as('company', 'patch', `/jobs/${own._id}`).send({ title: 'text' }),
    company: as('company', 'patch', `/companies/${own.company}`).send({ name: 'text' }),
    note: as('company', 'post', `/applications/${application._id}/notes`).send({ text: 'text' }),
    statusNote: as('company', 'patch', `/applications/${application._id}/status`).send({ status: 'rejected', note: 'text' }),
    interview: as('company', 'post', '/interviews').send({ applicationId: application._id }),
  };
  const statuses = {};
  for (const [name, attempt] of Object.entries(attempts)) statuses[name] = (await attempt).status;
  expect(statuses).toEqual(Object.fromEntries(Object.keys(attempts).map((name) => [name, 403])));
});

test('demo accounts and real people never meet', async () => {
  const real = await candidate({ name: 'Real Person', talentDiscovery: { isDiscoverable: true, consentedAt: new Date() } });
  const realCompany = await company();
  const realJob = await job(realCompany);
  const sample = await Job.findOne({ title: 'Data Engineer' });
  const [resume] = (await as('candidate', 'get', '/candidates/resumes')).body.data.resumes;
  expect((await api('post', `/applications/job/${sample._id}`, real).send({ resumeId: real.resumes[0]._id })).status).toBe(403);
  expect((await as('candidate', 'post', `/applications/job/${realJob._id}`).send({ resumeId: resume._id })).status).toBe(403);

  await models.ResumeAnalysis.deleteMany({});
  const search = async (request) => (await request.send({ query: 'python', scope: 'discoverable' })).body.meta.notSearchable;
  // Nothing is analysed yet, so this counts everyone each side could search.
  expect(await search(as('company', 'post', '/talent/search'))).toBe(2);
  expect(await search(api('post', '/talent/search', realCompany.user))).toBe(1);
});

test('a visitor can apply and decide, and it is undone later', async () => {
  const [resume] = (await as('candidate', 'get', '/candidates/resumes')).body.data.resumes;
  const open = await Job.findOne({ title: 'Python Backend Developer' });
  const sent = await as('candidate', 'post', `/applications/job/${open._id}`).send({ resumeId: resume._id });
  expect(sent.status).toBe(201);
  const seeded = await Application.findOne({ status: 'interview_scheduled', candidate: { $ne: sent.body.data.application.candidate } });
  const { length } = seeded.statusHistory;
  expect((await as('company', 'patch', `/applications/${seeded._id}/status`).send({ status: 'rejected' })).status).toBe(200);
  expect((await Interview.findOne({ application: seeded._id })).status).toBe('cancelled');
  await Job.updateOne({ _id: open._id }, { applicationDeadline: new Date(), status: 'closed' });

  await tidyDemo(); // Everything is recent, so the visitor may still be looking at it.
  expect(await Application.exists({ _id: sent.body.data.application._id })).toBeTruthy();
  expect((await Application.findById(seeded._id)).status).toBe('rejected');

  await tidyDemo({ age: 0 });
  expect(await Application.exists({ _id: sent.body.data.application._id })).toBeNull();
  const restored = await Application.findById(seeded._id);
  expect([restored.status, restored.statusHistory.length]).toEqual(['interview_scheduled', length]);
  expect((await Interview.findOne({ application: seeded._id })).status).toBe('scheduled');
  expect((await Job.findById(open._id)).daysRemaining).toBeGreaterThan(100);
  expect((await Job.findById(open._id)).status).toBe('active');
  expect(storage.files.size).toBe(planned().candidates); // The shared resume file is still there.
});

test('every sample job and resume can be analysed', async () => {
  await startAIWorker().waitUntilReady();
  await queueMissingAnalyses();
  const wanted = { jobs: await Job.countDocuments(), resumes: planned().applications + planned().candidates };
  let done;
  for (let i = 0; i < 200; i += 1) {
    done = {
      jobs: await models.JobAnalysis.countDocuments({ analysisStatus: 'COMPLETED' }),
      resumes: await models.ResumeAnalysis.countDocuments({ processingStatus: 'COMPLETED' }),
    };
    if (done.jobs >= wanted.jobs && done.resumes >= wanted.resumes) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  expect(done).toEqual(wanted);
});
