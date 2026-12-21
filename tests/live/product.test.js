/** Recruiter, candidate and admin rules. Requirements: see aiPipeline.test.js. */
const { connect, disconnect } = require('./setup');
const { DAY, api, person, candidate, company, job, jobBody, application, clearLimits, mailServer } = require('./factories');
const Application = require('../../src/models/Application');
const Company = require('../../src/models/Company');
const Interview = require('../../src/models/Interview');
const Job = require('../../src/models/Job');
const Notification = require('../../src/models/Notification');

const at = (days) => new Date(Date.now() + DAY * days).toISOString();

beforeAll(connect);
afterAll(disconnect);
beforeEach(clearLimits);

describe('jobs', () => {
  test('an owner cannot undo an administrator\'s moderation', async () => {
    const owner = await company();
    const admin = await person('admin');
    const post = await job(owner);
    const moderate = (status) => api('patch', `/admin/jobs/${post._id}/moderate`, admin).send({ status });
    const activate = () => api('patch', `/jobs/${post._id}`, owner.user).send({ status: 'active' });
    expect((await moderate('paused')).status).toBe(200);
    expect((await activate()).status).toBe(403);
    expect((await api('patch', `/jobs/${post._id}`, owner.user).send({ title: 'Better title' })).status).toBe(200);
    expect((await moderate('active')).status).toBe(200);
    expect((await api('patch', `/jobs/${post._id}`, owner.user).send({ status: 'paused' })).status).toBe(200);
    expect((await activate()).status).toBe(200);
  });

  test('salary and deadline must make sense', async () => {
    const owner = await company();
    const create = (fields) => api('post', '/jobs', owner.user).send(jobBody(fields));
    expect((await create({ salary: { min: 900, max: 100 } })).status).toBe(400);
    expect((await create({ salary: { min: 100, max: 900 } })).status).toBe(201);
    const old = await job(owner, { status: 'closed' });
    await Job.updateOne({ _id: old._id }, { applicationDeadline: at(-1) });
    const activate = (extra) => api('patch', `/jobs/${old._id}`, owner.user).send({ status: 'active', ...extra });
    expect((await activate()).status).toBe(400);
    expect((await activate({ applicationDeadline: at(5) })).status).toBe(200);
  });

  test('a job with applicants is closed, not deleted', async () => {
    const owner = await company();
    const [used, unused] = [await job(owner), await job(owner)];
    await application(await candidate(), used);
    expect((await api('delete', `/jobs/${used._id}`, owner.user)).status).toBe(409);
    expect(await Job.exists({ _id: used._id })).toBeTruthy();
    expect((await api('delete', `/jobs/${unused._id}`, owner.user)).status).toBe(204);
  });
});

describe('companies', () => {
  test('the owner of a deleted company loses access to applicants and posting', async () => {
    const owner = await company();
    const post = await job(owner);
    const sent = await application(await candidate(), post);
    expect((await api('delete', `/companies/${owner.doc._id}`, owner.user)).status).toBe(204);
    const attempts = [
      api('post', '/jobs', owner.user).send(jobBody()),
      api('patch', `/jobs/${post._id}`, owner.user).send({ status: 'active' }),
      api('get', '/applications/company', owner.user),
      api('get', `/applications/job/${post._id}`, owner.user),
      api('get', `/applications/${sent._id}`, owner.user),
      api('get', `/applications/${sent._id}/resume`, owner.user),
      api('patch', `/applications/${sent._id}/status`, owner.user).send({ status: 'accepted' }),
      api('post', `/applications/${sent._id}/notes`, owner.user).send({ text: 'x' }),
      api('post', '/interviews', owner.user).send({ applicationId: sent._id, scheduledAt: at(2) }),
      api('post', '/ai/matches', owner.user).send({ applicationId: sent._id }),
    ];
    const statuses = [];
    for (const attempt of attempts) statuses.push((await attempt).status);
    expect(statuses).toEqual([400, ...Array(9).fill(403)]);
  });

  test('a new profile after deletion starts unverified', async () => {
    const owner = await company();
    await api('delete', `/companies/${owner.doc._id}`, owner.user);
    const res = await api('post', '/companies', owner.user).send({
      name: 'Second Start', description: 'A new beginning for this company.', industry: 'Finance',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.company).toMatchObject({ name: 'Second Start', isVerified: false, verificationStatus: 'pending' });
    expect((await api('get', '/companies/me/profile', owner.user)).status).toBe(200);
  });

  test('a verified company that changes its name must be verified again', async () => {
    const owner = await company();
    const update = (body) => api('patch', `/companies/${owner.doc._id}`, owner.user).send(body);
    expect((await update({ description: 'Only the description has changed.' })).body.data.company.isVerified).toBe(true);
    expect((await update({ name: 'Famous Bank' })).body.data.company).toMatchObject({ isVerified: false, verificationStatus: 'pending' });
  });
});

describe('applications and interviews', () => {
  const setup = async (fields) => {
    const owner = await company();
    const who = await candidate();
    const sent = await application(who, await job(owner), fields);
    const schedule = (body = {}) =>
      api('post', '/interviews', owner.user).send({ applicationId: sent._id, scheduledAt: at(3), ...body });
    return { owner, who, sent, schedule };
  };

  test('withdrawing cancels the interview and tells the recruiter', async () => {
    const { owner, who, sent, schedule } = await setup();
    const { interview } = (await schedule()).body.data;
    expect((await api('delete', `/applications/${sent._id}/withdraw`, who)).status).toBe(204);
    expect((await Interview.findById(interview._id)).status).toBe('cancelled');
    expect(await Notification.countDocuments({ user: owner.user._id, title: 'Application Withdrawn' })).toBe(1);
  });

  test('no interview for a finished application, and no changes to a cancelled one', async () => {
    const rejected = await setup({ status: 'rejected' });
    expect((await rejected.schedule()).status).toBe(400);
    const { owner, schedule } = await setup();
    const { interview } = (await schedule()).body.data;
    const change = (body) => api('patch', `/interviews/${interview._id}`, owner.user).send(body);
    expect((await change({ scheduledAt: at(4) })).body.data.interview.status).toBe('rescheduled');
    expect((await api('patch', `/interviews/${interview._id}/cancel`, owner.user).send({})).status).toBe(200);
    expect((await change({ scheduledAt: at(5) })).status).toBe(400);
    expect((await api('patch', `/interviews/${interview._id}/cancel`, owner.user).send({})).status).toBe(400);
  });

  test('interview details are checked', async () => {
    const { schedule } = await setup();
    for (const bad of [{ scheduledAt: at(-1) }, { scheduledAt: 'soon' }, { type: 'telepathy' }, { timezone: 'Mars/Base' },
      { locationOrLink: 'x'.repeat(501) }, { applicationId: 'nope' }]) {
      expect([bad, (await schedule(bad)).status]).toEqual([bad, 400]);
    }
    // Without an offset the server would have to guess whose clock is meant.
    expect((await schedule({ scheduledAt: '2099-01-01T10:00' })).status).toBe(400);
  });

  test('an interview can be marked as done once its time has come', async () => {
    const { owner, schedule } = await setup();
    const { interview } = (await schedule()).body.data;
    const done = () => api('patch', `/interviews/${interview._id}`, owner.user).send({ status: 'completed' });
    expect((await done()).status).toBe(400);
    await Interview.updateOne({ _id: interview._id }, { scheduledAt: at(-1) });
    expect((await done()).body.data.interview.status).toBe('completed');
  });

  test('saving the same status twice does not repeat the history or the notification', async () => {
    const { owner, who, sent } = await setup();
    const review = () => api('patch', `/applications/${sent._id}/status`, owner.user).send({ status: 'reviewed' });
    expect((await review()).status).toBe(200);
    expect((await review()).status).toBe(200);
    expect((await Application.findById(sent._id)).statusHistory).toHaveLength(2);
    expect(await Notification.countDocuments({ user: who._id, type: 'application_status_changed' })).toBe(1);
  });

  test('a slow mail server does not hold up the recruiter', async () => {
    const mail = await mailServer({ silent: true });
    try {
      const { owner, sent } = await setup();
      const started = Date.now();
      const res = await api('patch', `/applications/${sent._id}/status`, owner.user).send({ status: 'reviewed' }).timeout(5000);
      expect(res.status).toBe(200);
      expect(Date.now() - started).toBeLessThan(1500);
    } finally {
      await mail.close();
    }
  });

  test('lists are complete and paged for people with many records', async () => {
    const owner = await company();
    const post = await job(owner);
    const people = await Promise.all(Array.from({ length: 23 }, () => candidate()));
    await Promise.all(people.map((p) => application(p, post)));
    const page = (p) => api('get', `/applications/company?page=${p}&limit=20`, owner.user);
    const [first, second] = [await page(1), await page(2)];
    expect([first.body.data.applications.length, second.body.data.applications.length, first.body.meta.total]).toEqual([20, 3, 23]);
    const ids = [...first.body.data.applications, ...second.body.data.applications].map((a) => a._id);
    expect(new Set(ids).size).toBe(23);
  });
});

describe('administration', () => {
  test('an administrator cannot lock themselves out', async () => {
    const admin = await person('admin');
    const set = (id, isActive) => api('patch', `/admin/users/${id}/status`, admin).send({ isActive });
    expect((await set(admin._id, false)).status).toBe(400);
    expect((await set((await candidate())._id, false)).status).toBe(200);
  });

  test('a rejected company cannot use its earlier verification', async () => {
    const owner = await company();
    const admin = await person('admin');
    await api('patch', `/admin/companies/${owner.doc._id}/reject`, admin).send({ reason: 'Documents missing' });
    expect(await Company.findById(owner.doc._id)).toMatchObject({ isVerified: false, verificationStatus: 'rejected' });
  });
});

describe('found while using the product', () => {
  test('websites with long endings and cleared fields are accepted', async () => {
    const owner = await company();
    const save = (body) => api('patch', `/companies/${owner.doc._id}`, owner.user).send(body);
    const saved = await save({ website: 'acme.technology', location: { city: '', state: '', country: 'India' } });
    expect(saved.status).toBe(200);
    expect(saved.body.data.company.website).toBe('https://acme.technology');
    expect((await save({ website: '' })).status).toBe(200);
    expect((await save({ website: 'javascript:alert(1)' })).status).toBe(400);
  });

  test('a salary can be given partly and removed again', async () => {
    const owner = await company();
    const post = await job(owner, { salary: { min: 10, max: 20 } });
    const save = (salary) => api('patch', `/jobs/${post._id}`, owner.user).send({ salary });
    expect((await save({ min: null })).body.data.job.salary).toMatchObject({ min: null, max: 20 });
    expect((await save({ min: 30 })).status).toBe(400);
    expect((await save({ min: null, max: null })).status).toBe(200);
  });

  test('nobody is told to expect an email that cannot be sent', async () => {
    const who = await person('candidate');
    const before = process.env.RESEND_API_KEY;
    process.env.RESEND_API_KEY = '';
    try {
      expect((await api('post', '/auth/forgot-password').send({ email: who.email })).status).toBe(503);
      expect((await api('post', '/auth/forgot-password').send({ email: 'nobody@test.com' })).status).toBe(503);
      expect((await api('post', '/auth/resend-verification', who)).status).toBe(503);
    } finally {
      process.env.RESEND_API_KEY = before;
    }
  });
});
