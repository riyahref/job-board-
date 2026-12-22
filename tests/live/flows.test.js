/** Whole flows, several API processes, recommendations and database use. Set up like aiPipeline.test.js. */
const { connect, disconnect } = require('./setup');
const { spawn } = require('child_process');
const mongoose = require('mongoose');
const makePdf = require('../../scripts/demo/pdf');
const startStorage = require('./storage');
const {
  PASSWORD, DAY, api, person, candidate, company, job, application, clearLimits, mailServer,
} = require('./factories');
const { createAdmin } = require('../../scripts/create-admin');
const { startAIWorker } = require('../../src/queues/aiQueue');
const { closeExpiredJobs } = require('../../src/utils/cronJobs');
const { signToken } = require('../../src/utils/jwt');
const models = Object.fromEntries(
  ['Application', 'AIProcessingJob', 'Interview', 'Job', 'JobMatch', 'Notification', 'ResumeAnalysis', 'User'].map((m) => [
    m, require(`../../src/models/${m}`),
  ])
);

const RESUME = makePdf(`Asha Rao
EXPERIENCE
Backend Engineer, Orbit Pay
Mar 2021 - Present
- Built FastAPI services on PostgreSQL
SKILLS
Python, FastAPI, PostgreSQL, Docker`);

async function until(check, label) {
  for (let i = 0; i < 150; i += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Timed out: ${label}`);
}

// Validation refuses a past deadline, so it has to pass afterwards.
const expire = async (j) => {
  await models.Job.updateOne({ _id: j._id }, { applicationDeadline: new Date(Date.now() - DAY) });
  return j;
};

let storage;
let mail;
beforeAll(async () => {
  await connect();
  storage = await startStorage({ port: 15099 });
  mail = await mailServer();
  await startAIWorker().waitUntilReady();
});
afterAll(async () => {
  await disconnect();
  await storage.close();
  await mail.close();
});
beforeEach(clearLimits);

const uploadResume = (who) =>
  api('post', '/candidates/resumes', who).attach('resume', RESUME, { filename: 'asha.pdf', contentType: 'application/pdf' });
const analyzed = (who, resumeId) =>
  until(async () => {
    const r = await api('get', `/ai/resumes/${resumeId}/analysis`, who);
    return r.body.data?.analysis?.processingStatus === 'COMPLETED';
  }, 'resume analysis');

describe('a candidate from upload to leaving', () => {
  test('upload, analysis, recommendations, application, interview and account deletion', async () => {
    const asha = await person('candidate');
    const acme = await company();
    const suitable = await job(acme, { title: 'Python Engineer' });
    const partial = await job(acme, { title: 'Data Engineer', requirements: ['Python', 'Snowflake', 'Airflow'] });
    const hidden = await job(acme, { title: 'Secret Pay', salary: { min: 5, max: 9, isVisible: false } });
    const others = [
      await job(acme, { title: 'Florist', requirements: ['Flower arranging'] }),
      await job(acme, { title: 'Python Draft', status: 'draft' }),
      await expire(await job(acme, { title: 'Python Expired' })),
    ];
    for (const j of [suitable, partial, hidden, ...others]) {
      expect((await api('post', `/ai/jobs/${j._id}/analyze`, acme.user)).status).toBe(202);
    }
    await until(async () => (await models.AIProcessingJob.countDocuments({ status: 'COMPLETED' })) >= 6, 'job analyses');

    expect((await api('get', '/ai/recommended-jobs', asha)).status).toBe(404); // No resume yet.
    const uploaded = await uploadResume(asha);
    expect(uploaded.status).toBe(201);
    const [{ _id: resumeId }] = (await api('get', '/candidates/resumes', asha)).body.data.resumes;
    if ((await api('get', `/ai/resumes/${resumeId}/analysis`, asha)).body.data?.analysis?.processingStatus !== 'COMPLETED') {
      await api('post', `/ai/resumes/${resumeId}/process`, asha);
    }
    await analyzed(asha, resumeId); // The worker downloaded the real file from storage.

    const list = await api('get', '/ai/recommended-jobs', asha);
    expect(list.status).toBe(200);
    const { recommendations, notice, notConsidered } = list.body.data;
    const titles = recommendations.map((r) => r.job.title);
    expect(titles.sort()).toEqual(['Data Engineer', 'Python Engineer', 'Secret Pay']);
    expect(recommendations[2].job.title).toBe('Data Engineer'); // Most is missing, so it comes last.
    expect(recommendations.find((r) => r.job.title === 'Data Engineer').missing).toEqual(
      expect.arrayContaining(['Snowflake', 'Airflow'])
    );
    expect(recommendations.find((r) => r.job.title === 'Secret Pay').job.salary).toBeUndefined();
    expect(recommendations.every((r) => r.matched.includes('Python') && r.explanation)).toBe(true);
    expect(notice).toMatch(/not a prediction/);
    expect(notConsidered).toBe(0);

    // The same number as the full evaluation the candidate can open next.
    const match = await api('post', '/ai/matches', asha).send({ jobId: suitable._id, resumeId });
    expect([200, 202]).toContain(match.status);
    const saved = await until(() => models.JobMatch.findOne({ candidateId: asha._id, jobId: suitable._id }), 'match');
    expect(recommendations.find((r) => r.job.title === 'Python Engineer').overallScore).toBe(saved.overallScore);

    const applied = await api('post', `/applications/job/${suitable._id}`, asha)
      .field('coverLetter', 'Hello')
      .attach('resume', RESUME, { filename: 'a.pdf', contentType: 'application/pdf' });
    expect(applied.status).toBe(201);
    expect(storage.files.size).toBe(2);
    await mail.next(new RegExp(`To: ${asha.email}[\\s\\S]*Python Engineer`));
    expect((await api('get', '/ai/recommended-jobs', asha)).body.data.recommendations.map((r) => r.job.title))
      .not.toContain('Python Engineer');

    const { _id: applicationId } = applied.body.data.application;
    const link = (await api('get', `/applications/${applicationId}/resume`, acme.user)).body.data.resumeUrl;
    const file = await fetch(link);
    expect(Buffer.from(await file.arrayBuffer()).equals(RESUME)).toBe(true);

    const interview = await api('post', '/interviews', acme.user)
      .send({ applicationId, scheduledAt: new Date(Date.now() + DAY).toISOString() });
    expect(interview.status).toBe(201);

    expect((await api('delete', '/auth/account', asha).send({ password: 'not-my-password' })).status).toBe(400);
    expect((await api('delete', '/auth/account', asha).send({ password: PASSWORD })).status).toBe(204);
    expect((await api('get', '/auth/me', asha)).status).toBe(401);
    expect(storage.files.size).toBe(0);
    for (const [name, filter] of [
      ['User', { _id: asha._id }], ['Application', { candidate: asha._id }], ['Interview', { candidate: asha._id }],
      ['ResumeAnalysis', { userId: asha._id }], ['JobMatch', { candidateId: asha._id }], ['Notification', { user: asha._id }],
    ]) {
      expect([name, await models[name].countDocuments(filter)]).toEqual([name, 0]);
    }
    expect((await models.Job.findById(suitable._id)).totalApplications).toBe(0);
    expect(await models.Notification.countDocuments({ user: acme.user._id, title: 'Application Withdrawn' })).toBe(1);
  });

  test('only candidates can delete their own account here', async () => {
    const acme = await company();
    expect((await api('delete', '/auth/account', acme.user).send({ password: PASSWORD })).status).toBe(403);
  });

  test('when storage fails the candidate is told, and nothing is half saved', async () => {
    const who = await person('candidate');
    const acme = await company();
    const j = await job(acme);
    storage.state.fail = true;
    try {
      expect((await uploadResume(who)).status).toBe(503);
      const applied = await api('post', `/applications/job/${j._id}`, who)
        .attach('resume', RESUME, { filename: 'a.pdf', contentType: 'application/pdf' });
      expect(applied.status).toBe(503);
    } finally {
      storage.state.fail = false;
    }
    expect((await models.User.findById(who._id)).resumes).toHaveLength(0);
    expect(await models.Application.countDocuments({ candidate: who._id })).toBe(0);
  });
});

describe('two things at the same moment', () => {
  test('applying twice creates one application and leaves no extra file', async () => {
    const who = await person('candidate');
    const j = await job(await company());
    const before = storage.files.size;
    const answers = await Promise.all([1, 2, 3].map(() =>
      api('post', `/applications/job/${j._id}`, who).attach('resume', RESUME, { filename: 'a.pdf', contentType: 'application/pdf' })
    ));
    expect(answers.map((a) => a.status).sort()).toEqual([201, 409, 409]);
    expect(storage.files.size).toBe(before + 1);
    expect((await models.Job.findById(j._id)).totalApplications).toBe(1);
  });

  test('accepting and rejecting an application: one wins', async () => {
    const acme = await company();
    const who = await candidate();
    const a = await application(who, await job(acme));
    const answers = await Promise.all(['accepted', 'rejected'].map((status) =>
      api('patch', `/applications/${a._id}/status`, acme.user).send({ status })
    ));
    const statuses = answers.map((r) => r.status).sort();
    expect(statuses[0]).toBe(200);
    expect([400, 409]).toContain(statuses[1]);
    expect((await models.Application.findById(a._id)).statusHistory).toHaveLength(2);
  });
});

describe('several API processes', () => {
  const children = [];
  afterAll(() => children.forEach((c) => c.kill()));

  const startApi = (port) =>
    new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['server.js'], {
        env: { ...process.env, NODE_ENV: 'development', PORT: port, MONGO_URI: process.env.LIVE_MONGO_URI, AI_WORKER_MODE: 'separate' },
      });
      children.push(child);
      let output = '';
      const read = (d) => {
        output += d;
        if (output.includes(`on port ${port}`)) resolve(`http://127.0.0.1:${port}/api/v1`);
      };
      child.stdout.on('data', read);
      child.stderr.on('data', read);
      child.on('exit', () => reject(new Error(`API stopped: ${output.slice(-500)}`)));
    });

  test('share logouts, password guesses and request limits', async () => {
    const [a, b] = await Promise.all([startApi(15101), startApi(15102)]);
    const who = await person('candidate');
    const send = (base, method, path, body, token) =>
      fetch(base + path, {
        method, body: body && JSON.stringify(body),
        headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      });

    const token = signToken(who._id.toString(), 'candidate');
    expect((await send(b, 'GET', '/auth/me', null, token)).status).toBe(200);
    expect((await send(a, 'POST', '/auth/logout', null, token)).status).toBe(200);
    expect((await send(b, 'GET', '/auth/me', null, token)).status).toBe(401);

    const statuses = [];
    for (let i = 0; i < 12; i += 1) {
      statuses.push((await send(i % 2 ? a : b, 'POST', '/auth/login', { email: who.email, password: 'wrong-password' })).status);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401)); // Five on each, ten together.
    expect(statuses.slice(10)).toEqual([429, 429]);
  });
});

describe('database', () => {
  test('the lists people open use an index', async () => {
    const id = new mongoose.Types.ObjectId();
    const { Job, Application, Notification, User } = models;
    const queries = {
      'open jobs': Job.find({ status: 'active', applicationDeadline: { $gt: new Date() } }).sort('-createdAt -_id'),
      'my jobs': Job.find({ postedBy: id }).sort('-createdAt -_id'),
      'company jobs': Job.find({ company: id, status: { $ne: 'draft' } }).sort('-createdAt -_id'),
      'my applications': Application.find({ candidate: id }).sort('-createdAt -_id'),
      'company applicants': Application.find({ company: id }).sort('-createdAt -_id'),
      'job applicants': Application.find({ job: id }).sort('-createdAt -_id'),
      'file still used by an application': Application.find({ resumePublicId: 'x' }),
      'file still used by a profile': User.find({ 'resumes.publicId': 'x' }),
      notifications: Notification.find({ user: id }).sort('-createdAt -_id'),
      'unread count': Notification.find({ user: id, isRead: false }),
      'reset link': User.find({ passwordResetToken: 'x' }),
    };
    for (const [name, query] of Object.entries(queries)) {
      const plan = JSON.stringify((await query.explain('queryPlanner')).queryPlanner.winningPlan);
      expect([name, plan.includes('IXSCAN'), plan.includes('COLLSCAN')]).toEqual([name, true, false]);
    }
  });

  test('expired jobs are closed, and others are not', async () => {
    const acme = await company();
    const old = await expire(await job(acme));
    const open = await job(acme);
    await closeExpiredJobs();
    expect((await models.Job.findById(old._id)).status).toBe('closed');
    expect((await models.Job.findById(open._id)).status).toBe('active');
  });

  test('an administrator is created once and never replaces an account', async () => {
    const admin = await createAdmin({ email: 'boss@test.com', name: 'Boss', password: 'long-password' });
    expect((await api('get', '/admin/overview', admin)).status).toBe(200);
    const who = await person('candidate');
    await expect(createAdmin({ email: who.email, name: 'Boss', password: 'long-password' })).rejects.toThrow(/already exists/);
    await expect(createAdmin({ email: 'x@test.com', name: 'Boss' })).rejects.toThrow(/required/i);
  });
});
