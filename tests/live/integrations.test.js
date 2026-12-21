/** Email through Resend, stored files, and changes that happen at the same moment. Set up like aiPipeline.test.js. */
const { connect, disconnect } = require('./setup');
const crypto = require('crypto');
const request = require('supertest');
const app = require('../../src/app');
const startStorage = require('./storage');
const makePdf = require('./pdf');
const { DAY, api, person, candidate, company, job, application, clearLimits, mailServer } = require('./factories');
const { finishEmails } = require('../../src/utils/email');
const { repairApplicationCounts } = require('../../src/utils/cronJobs');
const { retryFileDeletions } = require('../../src/services/aiAnalysis');
const { deleteCandidate } = require('../../src/services/accounts');
const logger = require('../../src/utils/logger');
const [Application, EmailDelivery, FileDeletion, Interview, Job, User] = [
  'Application', 'EmailDelivery', 'FileDeletion', 'Interview', 'Job', 'User',
].map((name) => require(`../../src/models/${name}`));

const at = (days) => new Date(Date.now() + DAY * days).toISOString();
let mail;
let storage;
beforeAll(async () => {
  await connect();
  storage = await startStorage({ port: 15099 });
});
afterAll(async () => {
  await disconnect();
  await storage.close();
});
beforeEach(async () => {
  await clearLimits();
  mail = await mailServer();
  storage.state.fail = false;
});
afterEach(async () => {
  await finishEmails();
  await mail.close();
});

const resend = (who) => api('post', '/auth/resend-verification', who);

describe('sending email', () => {
  test('uses the key, the sender and one idempotency key, and "accepted" is not called "delivered"', async () => {
    const who = await person('candidate');
    expect((await resend(who)).status).toBe(200);
    await finishEmails();
    expect(mail.requests).toHaveLength(1);
    expect(mail.requests[0]).toMatchObject({
      authorization: 'Bearer test-key', mail: { from: 'HireLens <test@hirelens.test>', to: who.email },
    });
    const record = (await EmailDelivery.findOne({ providerId: mail.ids.get(mail.requests[0].key) })).toObject();
    expect(record).toMatchObject({ status: 'accepted', kind: 'email_verification' });
    expect(JSON.stringify(record)).not.toContain(who.email);
  });

  test('a lost answer is retried with the same key, so only one email goes out', async () => {
    mail.state.answers = ['lost'];
    await resend(await person('candidate'));
    await finishEmails(6000);
    expect(mail.requests).toHaveLength(2);
    expect(mail.requests[0].key).toBe(mail.requests[1].key);
    expect(mail.messages).toHaveLength(1);
  });

  test('errors at Resend and a full rate limit are retried', async () => {
    mail.state.answers = [[429, { name: 'rate_limit_exceeded' }, { 'retry-after': '1' }]];
    await resend(await person('candidate'));
    await finishEmails(6000);
    expect(mail.messages).toHaveLength(1);
  });

  test.each([
    [401, 'validation_error'], [403, 'validation_error'], [422, 'validation_error'], [429, 'daily_quota_exceeded'],
  ])('%i %s is final, and the log names no person', async (status, name) => {
    const lines = [];
    const spy = jest.spyOn(logger, 'error').mockImplementation((...line) => lines.push(JSON.stringify(line)));
    const who = await person('candidate');
    mail.state.answers = [[status, { name, message: `cannot send to ${who.email}` }]];
    await resend(who);
    await finishEmails(3500);
    spy.mockRestore();
    expect(mail.requests).toHaveLength(1);
    expect(lines.join()).toContain(name);
    expect(lines.join()).not.toContain(who.email);
  });

  test('the request does not wait for a slow or missing email service', async () => {
    const before = process.env.RESEND_API_URL;
    process.env.RESEND_API_URL = 'http://127.0.0.1:1';
    const started = Date.now();
    expect((await resend(await person('candidate'))).status).toBe(200);
    expect(Date.now() - started).toBeLessThan(1500);
    process.env.RESEND_API_URL = before;
  });
});

describe('delivery reports', () => {
  const report = (type, emailId, { age = 0, secret = process.env.RESEND_WEBHOOK_SECRET, change = '' } = {}) => {
    const body = JSON.stringify({ type, data: { email_id: emailId, to: ['private@test.com'] } });
    const timestamp = String(Math.floor(Date.now() / 1000) - age);
    const signature = crypto
      .createHmac('sha256', Buffer.from(secret.slice(6), 'base64')).update(`msg_1.${timestamp}.${body}`).digest('base64');
    return request(app)
      .post('/api/v1/webhooks/resend')
      .set({ 'content-type': 'application/json', 'svix-id': 'msg_1', 'svix-timestamp': timestamp, 'svix-signature': `v1,AAAA v1,${signature}` })
      .send(body + change);
  };
  const state = async (id) => (await EmailDelivery.findOne({ providerId: id }))?.status;

  test('are stored, and a late one does not move an email back', async () => {
    expect((await report('email.delivered', 'm1')).status).toBe(200);
    expect(await state('m1')).toBe('delivered');
    await EmailDelivery.record({ providerId: 'm1', status: 'accepted', kind: 'password_reset' });
    await report('email.delivery_delayed', 'm1');
    expect(await state('m1')).toBe('delivered');
    expect((await EmailDelivery.findOne({ providerId: 'm1' })).kind).toBe('password_reset');
    await report('email.complained', 'm1');
    expect(await state('m1')).toBe('complained');
    for (const status of ['bounced', 'failed']) {
      await report(`email.${status}`, `m-${status}`);
      expect(await state(`m-${status}`)).toBe(status);
    }
    expect((await report('email.opened', 'm2')).status).toBe(200);
    expect(await state('m2')).toBeUndefined();
  });

  test('are refused when forged, changed, old or not configured', async () => {
    expect((await report('email.delivered', 'x', { secret: 'whsec_b3RoZXI=' })).status).toBe(401);
    expect((await report('email.delivered', 'x', { change: ' ' })).status).toBe(401);
    expect((await report('email.delivered', 'x', { age: 600 })).status).toBe(401);
    expect((await request(app).post('/api/v1/webhooks/resend').send({ type: 'email.delivered' })).status).toBe(401);
    const before = process.env.RESEND_WEBHOOK_SECRET;
    process.env.RESEND_WEBHOOK_SECRET = '';
    expect((await report('email.delivered', 'x', { secret: before })).status).toBe(404);
    process.env.RESEND_WEBHOOK_SECRET = before;
    expect(await state('x')).toBeUndefined();
  });
});

describe('emails about applications and interviews', () => {
  test('candidate and recruiter are told about every step, without private details', async () => {
    const owner = await company();
    const who = await candidate({ name: 'Asha Private' });
    const post = await job(owner);
    const sent = await api('post', `/applications/job/${post._id}`, who).send({ resumeId: who.resumes[0]._id });
    expect(sent.status).toBe(201);
    await mail.next(new RegExp(`To: ${who.email}\\n.*\\nSubject: Application received`));
    const toRecruiter = await mail.next(new RegExp(`To: ${owner.user.email}\\n.*\\nSubject: New application`));
    expect(toRecruiter).not.toMatch(/Asha|candidate\d+@/);

    const id = sent.body.data.application._id;
    const when = at(3);
    const made = await api('post', '/interviews', owner.user).send({
      applicationId: id, scheduledAt: when, timezone: 'Asia/Kolkata', locationOrLink: 'https://meet.test/abc', notes: 'secret-note',
    });
    expect(made.status).toBe(201);
    const scheduled = await mail.next(/Subject: Interview scheduled/);
    const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(when));
    expect(scheduled).toContain(`${time} (Asia/Kolkata)`);
    expect(scheduled).toContain('https://meet.test/abc');
    expect(scheduled).not.toContain('secret-note');

    const path = `/interviews/${made.body.data.interview._id}`;
    expect((await api('patch', path, owner.user).send({ notes: 'only for us' })).status).toBe(200);
    expect((await api('patch', path, owner.user).send({ scheduledAt: at(4) })).status).toBe(200);
    await mail.next(/Subject: Interview changed/);
    expect((await api('patch', `${path}/cancel`, owner.user).send({ reason: '<b>Office closed</b>' })).status).toBe(200);
    expect(await mail.next(/Subject: Interview cancelled/)).toContain('&lt;b&gt;Office closed');
    expect(mail.messages.filter((m) => /Subject: Interview changed/.test(m))).toHaveLength(1);
  });

  test('withdrawing before an interview tells the recruiter', async () => {
    const owner = await company();
    const who = await candidate();
    const sent = await application(who, await job(owner));
    await api('post', '/interviews', owner.user).send({ applicationId: sent._id, scheduledAt: at(2), timezone: 'UTC' });
    expect((await api('delete', `/applications/${sent._id}/withdraw`, who)).status).toBe(204);
    await mail.next(new RegExp(`To: ${owner.user.email}\\n.*\\nSubject: Interview cancelled`));
  });
});

describe('two things at the same moment', () => {
  const setUp = async () => {
    const owner = await company();
    const who = await candidate();
    return { owner, who, sent: await application(who, await job(owner)) };
  };
  const schedule = (owner, sent) =>
    api('post', '/interviews', owner.user).send({ applicationId: sent._id, scheduledAt: at(2), timezone: 'UTC' });

  test('scheduling an interview never undoes a rejection', async () => {
    for (let i = 0; i < 8; i += 1) {
      const { owner, sent } = await setUp();
      await Promise.all([
        schedule(owner, sent).then((r) => r),
        api('patch', `/applications/${sent._id}/status`, owner.user).send({ status: 'rejected' }).then((r) => r),
      ]);
      const { status } = await Application.findById(sent._id);
      const open = await Interview.countDocuments({ application: sent._id, status: { $in: ['scheduled', 'rescheduled'] } });
      expect([status, open]).toEqual(status === 'rejected' ? ['rejected', 0] : ['interview_scheduled', 1]);
    }
  });

  test('a decision made between reading and writing is kept', async () => {
    const { owner, sent } = await setUp();
    const create = Interview.create.bind(Interview);
    const spy = jest.spyOn(Interview, 'create').mockImplementationOnce(async (doc) => {
      await Application.updateOne({ _id: sent._id }, { status: 'rejected' });
      return create(doc);
    });
    expect((await schedule(owner, sent)).status).toBe(409);
    spy.mockRestore();
    expect((await Application.findById(sent._id)).status).toBe('rejected');
    expect(await Interview.countDocuments({ application: sent._id })).toBe(0);
  });

  test('rejecting cancels the interview, and moving a cancelled interview does not revive it', async () => {
    const { owner, sent } = await setUp();
    const { _id } = (await schedule(owner, sent)).body.data.interview;
    const stale = await Interview.findById(_id);
    expect((await api('patch', `/applications/${sent._id}/status`, owner.user).send({ status: 'rejected' })).status).toBe(200);
    expect((await Interview.findById(_id)).status).toBe('cancelled');
    const spy = jest.spyOn(Interview, 'findById').mockResolvedValueOnce(stale); // Read just before the rejection.
    expect((await api('patch', `/interviews/${_id}`, owner.user).send({ scheduledAt: at(9) })).status).toBe(409);
    spy.mockRestore();
    expect((await Interview.findById(_id)).status).toBe('cancelled');
  });

  test('an application sent while the account is being deleted leaves nothing behind', async () => {
    const owner = await company();
    const who = await candidate();
    const post = await job(owner);
    const remove = User.deleteOne.bind(User);
    const spy = jest.spyOn(User, 'deleteOne').mockImplementationOnce(async (filter) => {
      await application(who, post);
      return remove(filter);
    });
    await deleteCandidate(who._id);
    spy.mockRestore();
    expect(await Application.countDocuments({ candidate: who._id })).toBe(0);
  });
});

describe('stored files', () => {
  const RESUME = makePdf('Nobody\nSKILLS\nPython');
  const uploadResume = (who) => api('post', '/candidates/resumes', who).attach('resume', RESUME, { filename: 'a.pdf', contentType: 'application/pdf' });
  beforeEach(() => FileDeletion.deleteMany({}));

  test('one lost connection is not noticed by the person', async () => {
    const who = await person('candidate');
    storage.state.failOnce = true;
    const sent = await uploadResume(who);
    expect(sent.status).toBe(201);
    expect(storage.files.size).toBe(1);
    storage.state.failOnce = true;
    expect((await api('delete', `/candidates/resumes/${sent.body.data.resume._id}`, who)).status).toBe(204);
    expect(storage.files.size).toBe(0);
    expect(await FileDeletion.countDocuments()).toBe(0);
  });

  test('a deletion that fails is repeated until the file is gone', async () => {
    const who = await person('candidate');
    const { _id } = (await uploadResume(who)).body.data.resume;
    expect(storage.files.size).toBe(1);
    storage.state.fail = true;
    expect((await api('delete', `/candidates/resumes/${_id}`, who)).status).toBe(204);
    await retryFileDeletions();
    expect((await FileDeletion.find())[0].attempts).toBe(2);
    expect(storage.files.size).toBe(1);
    storage.state.fail = false;
    await retryFileDeletions();
    expect(storage.files.size).toBe(0);
    expect(await FileDeletion.countDocuments()).toBe(0);
  });

  test('an upload without an answer is cleaned up, and a file in use is never deleted', async () => {
    storage.state.fail = true;
    expect((await uploadResume(await person('candidate'))).status).toBe(503);
    expect(await FileDeletion.countDocuments()).toBe(1);
    storage.state.fail = false;
    const who = await person('candidate');
    await uploadResume(who);
    const { publicId } = (await User.findById(who._id).select('+resumes.publicId')).resumes[0];
    await FileDeletion.add(publicId);
    await retryFileDeletions();
    expect(storage.files.has(publicId)).toBe(true);
    expect(await FileDeletion.countDocuments()).toBe(0);
  });

  test('delivery copies are cleared as well', async () => {
    const who = await person('candidate');
    const { _id } = (await uploadResume(who)).body.data.resume;
    await api('delete', `/candidates/resumes/${_id}`, who);
    expect(storage.state.lastDestroy).toMatch(/invalidate/);
  });
});

test('application counts are repaired', async () => {
  const owner = await company();
  const [a, b, c] = [await job(owner), await job(owner), await job(owner)];
  await application(await candidate(), a);
  await Job.updateOne({ _id: b._id }, { totalApplications: 7 });
  await repairApplicationCounts();
  const counts = await Promise.all([a, b, c].map(async ({ _id }) => (await Job.findById(_id)).totalApplications));
  expect(counts).toEqual([1, 0, 0]);
});

describe('every route', () => {
  const routes = require('../fixtures/routeAccess.json').map(({ route, access }) => {
    const [method, route_] = route.split(' ');
    return { method: method.toLowerCase(), path: route_.replace(/:\w+/g, '0123456789abcdef01234567'), who: access };
  });
  const guarded = routes.filter(({ who }) => !['all', 'public', 'Resend'].includes(who));

  test('refuses people who are not signed in', async () => {
    expect(guarded.length).toBeGreaterThan(40);
    const open = [];
    for (const { method, path: p } of guarded) {
      const { status } = await api(method, p);
      if (status !== 401) open.push(`${method} ${p} ${status}`);
    }
    expect(open).toEqual([]);
  });

  test('refuses roles that the reference does not name', async () => {
    const people = { candidate: await candidate(), company: (await company()).user, admin: await person('admin') };
    const names = { candidate: /candidate|applicant|signed in|same people|owner of the work/, company: /company|owner|signed in|same people/, admin: /admin|signed in|same people|owner of the work/ };
    const open = [];
    for (const { method, path: p, who } of guarded) {
      for (const role of Object.keys(people)) {
        if (names[role].test(who)) continue;
        const { status } = await api(method, p, people[role]).send({});
        if (status !== 403) open.push(`${role}: ${method} ${p} ${status}`);
      }
      await clearLimits();
    }
    expect(open).toEqual([]);
  });

  test('hides one company from another', async () => {
    const [mine, theirs] = [await company(), await company()];
    const who = await candidate();
    const post = await job(theirs);
    const sent = await application(who, post);
    const { interview } = (
      await api('post', '/interviews', theirs.user).send({ applicationId: sent._id, scheduledAt: at(2), timezone: 'UTC' })
    ).body.data;
    const stranger = await candidate();
    const attempts = [
      ['patch', `/companies/${theirs.doc._id}`, mine.user, { name: 'Taken over' }],
      ['delete', `/companies/${theirs.doc._id}`, mine.user],
      ['patch', `/jobs/${post._id}`, mine.user, { title: 'Taken over' }],
      ['delete', `/jobs/${post._id}`, mine.user],
      ['get', `/applications/job/${post._id}`, mine.user],
      ['get', `/applications/${sent._id}`, mine.user],
      ['get', `/applications/${sent._id}/resume`, mine.user],
      ['patch', `/applications/${sent._id}/status`, mine.user, { status: 'rejected' }],
      ['post', `/applications/${sent._id}/notes`, mine.user, { text: 'hello' }],
      ['post', '/interviews', mine.user, { applicationId: sent._id, scheduledAt: at(2), timezone: 'UTC' }],
      ['patch', `/interviews/${interview._id}`, mine.user, { notes: 'x' }],
      ['patch', `/interviews/${interview._id}/cancel`, mine.user, {}],
      ['post', `/ai/jobs/${post._id}/analyze`, mine.user],
      ['get', `/ai/applications/${sent._id}/match`, mine.user],
      ['get', `/applications/${sent._id}`, stranger],
      ['get', `/applications/${sent._id}/resume`, stranger],
      ['delete', `/applications/${sent._id}/withdraw`, stranger],
      ['delete', `/candidates/resumes/${who.resumes[0]._id}`, stranger],
      ['get', `/candidates/resumes/${who.resumes[0]._id}/download`, stranger],
      ['post', `/ai/resumes/${who.resumes[0]._id}/process`, stranger],
      ['get', `/ai/resumes/${who.resumes[0]._id}/analysis`, stranger],
      ['get', `/ai/applications/${sent._id}/match`, stranger],
    ];
    const allowed = [];
    for (const [method, p, user, body] of attempts) {
      const { status } = await api(method, p, user).send(body);
      if (![403, 404].includes(status)) allowed.push(`${method} ${p} ${status}`);
    }
    expect(allowed).toEqual([]);
    expect((await Interview.findById(interview._id)).status).toBe('scheduled');
  });
});
