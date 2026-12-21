/** Authentication, rate limits, input handling and resume links. Requirements: see aiPipeline.test.js. */
const { connect, disconnect } = require('./setup');
const { PASSWORD, api, person, candidate, company, job, application, clearLimits, mailServer } = require('./factories');
const request = require('supertest');
const app = require('../../src/app');
const redis = require('../../src/config/redis');
const User = require('../../src/models/User');

const login = (email, password = PASSWORD) => api('post', '/auth/login').send({ email, password });
const tokenFrom = (mail) => mail.match(/token=([a-f0-9]{64})/)[1];
const as = (token, method, path) => api(method, path).set('Authorization', `Bearer ${token}`);

beforeAll(connect);
afterAll(disconnect);
beforeEach(clearLimits);
afterEach(() => jest.restoreAllMocks());

describe('sessions', () => {
  test('logout does not claim success when the token could not be revoked', async () => {
    const user = await candidate();
    jest.spyOn(redis, 'setex').mockRejectedValueOnce(new Error('down'));
    expect((await api('post', '/auth/logout', user)).status).toBe(503);
    expect((await request(app).post('/api/v1/auth/logout')).status).toBe(200);
  });

  test('changing the password ends other sessions and returns a new one', async () => {
    const user = await candidate();
    const old = (await login(user.email)).body.data.token;
    const change = (body) => as(old, 'patch', '/auth/password').send(body);
    expect((await change({ currentPassword: 'wrong-password', newPassword: 'new-password-1' })).status).toBe(400);
    await new Promise((r) => setTimeout(r, 1100)); // Token times are whole seconds.
    const res = await change({ currentPassword: PASSWORD, newPassword: 'new-password-1' });
    expect(res.status).toBe(200);
    expect((await as(old, 'get', '/auth/me')).status).toBe(401);
    expect((await as(res.body.data.token, 'get', '/auth/me')).status).toBe(200);
    expect((await login(user.email)).status).toBe(401);
    expect((await login(user.email, 'new-password-1')).status).toBe(200);
  });

  test('a forgotten password can be reset once, by email, without revealing who has an account', async () => {
    const mail = await mailServer();
    try {
      const user = await candidate();
      const old = (await login(user.email)).body.data.token;
      const unknown = await api('post', '/auth/forgot-password').send({ email: 'nobody@test.com' });
      const known = await api('post', '/auth/forgot-password').send({ email: user.email });
      expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
      expect(known.status).toBe(200);
      const token = tokenFrom(await mail.next(/token=/));
      expect(JSON.stringify(await User.findById(user._id).select('+passwordResetToken'))).not.toContain(token);

      await new Promise((r) => setTimeout(r, 1100));
      const reset = (t) => api('post', '/auth/reset-password').send({ token: t, password: 'new-password-2' });
      expect((await reset('0'.repeat(64))).status).toBe(400);
      expect((await reset(token)).status).toBe(200);
      expect((await reset(token)).status).toBe(400);
      expect((await as(old, 'get', '/auth/me')).status).toBe(401);
      expect((await login(user.email, 'new-password-2')).status).toBe(200);
      expect(mail.messages).toHaveLength(1);
    } finally {
      await mail.close();
    }
  });

  test('an expired reset link is refused', async () => {
    const mail = await mailServer();
    try {
      const user = await candidate();
      await api('post', '/auth/forgot-password').send({ email: user.email });
      const token = tokenFrom(await mail.next(/token=/));
      await User.updateOne({ _id: user._id }, { passwordResetExpires: new Date(Date.now() - 1000) });
      expect((await api('post', '/auth/reset-password').send({ token, password: 'new-password-3' })).status).toBe(400);
    } finally {
      await mail.close();
    }
  });

  test('registering sends a link that confirms the email address', async () => {
    const mail = await mailServer();
    try {
      const res = await api('post', '/auth/register').send({ name: 'New Person', email: 'new.person@test.com', password: PASSWORD });
      expect(res.status).toBe(201);
      expect(res.body.data.user.isEmailVerified).toBe(false);
      const token = tokenFrom(await mail.next(/verify-email/));
      expect((await api('post', '/auth/verify-email').send({ token })).status).toBe(200);
      const me = await as(res.body.data.token, 'get', '/auth/me');
      expect(me.body.data.user.isEmailVerified).toBe(true);
    } finally {
      await mail.close();
    }
  });
});

describe('rate limits', () => {
  test('a counter that lost its expiry does not lock anyone out for ever', async () => {
    const user = await candidate();
    await login(user.email, 'wrong-password');
    const keys = await redis.keys('rl:*');
    await Promise.all(keys.map((k) => redis.persist(k)));
    await login(user.email, 'wrong-password');
    const ttls = await Promise.all((await redis.keys('rl:*')).map((k) => redis.pttl(k)));
    expect(ttls.every((t) => t > 0)).toBe(true);
  });

  test('an office behind one address can sign in, but guessing is stopped', async () => {
    const users = await Promise.all(Array.from({ length: 12 }, () => candidate()));
    for (const u of users) expect((await login(u.email)).status).toBe(200);
    const statuses = [];
    for (let i = 0; i < 11; i += 1) statuses.push((await login(users[0].email, 'wrong-password')).status);
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });

  test('guessing one account from many addresses is stopped', async () => {
    const user = await candidate();
    const other = await candidate();
    const from = (ip, email, password) =>
      request(app).post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({ email, password });
    for (let i = 0; i < 20; i += 1) expect((await from(`10.0.0.${i}`, user.email, 'wrong-password')).status).toBe(401);
    expect((await from('10.0.1.1', user.email, PASSWORD)).status).toBe(429);
    expect((await from('10.0.1.1', other.email, PASSWORD)).status).toBe(200);
  });

  test('signed-in people behind one address do not use up each other\'s requests', async () => {
    const [a, b] = [await candidate(), await candidate()];
    for (let i = 0; i < 101; i += 1) expect((await api('get', '/auth/me', a)).status).toBe(200);
    const res = await api('get', '/auth/me', b);
    expect(Number(res.headers['ratelimit-remaining'])).toBeGreaterThan(500);
  });
});

describe('input', () => {
  test('ordinary email addresses are accepted, and a hostile one cannot stall the server', async () => {
    for (const email of ['jo+jobs@test.com', 'jo@company.info', 'jo@startup.online']) {
      const res = await api('post', '/auth/register').send({ name: 'Jo', email, password: PASSWORD });
      expect([email, res.status]).toEqual([email, 201]);
      await clearLimits();
    }
    const started = Date.now();
    await api('post', '/auth/register').send({ name: 'Jo', email: `${'a'.repeat(29)}@test.info`, password: PASSWORD });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test('names up to 50 characters are accepted, as the message says', async () => {
    const res = await api('post', '/auth/register').send({ name: 'N'.repeat(45), email: 'long.name@test.com', password: PASSWORD });
    expect(res.status).toBe(201);
  });

  test('bad requests get a 4xx answer, not a server error', async () => {
    const user = await candidate();
    const post = (body) => request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send(body);
    expect((await post('{"email":')).status).toBe(400);
    expect((await post(JSON.stringify({ email: 'x'.repeat(300000) }))).status).toBe(413);
    const big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(6 * 1024 * 1024)]);
    const upload = await api('post', '/candidates/resumes', user).attach('resume', big, { filename: 'a.pdf', contentType: 'application/pdf' });
    expect(upload.status).toBe(413);
  });

  test('odd list parameters never cause a server error', async () => {
    const admin = await person('admin');
    const { user: owner } = await company();
    const paths = [
      ['/jobs?page=abc&limit=xyz'], ['/jobs?city=a&city=b'], ['/jobs?search=a&search=b'], ['/jobs?sort=$where'],
      ['/jobs?sort=postedBy.password'], ['/jobs?minSalary=abc'], ['/jobs?jobType=a&jobType=b'],
      ['/applications/company?page=abc&limit=abc', owner], ['/applications/company?limit=-5', owner],
      ['/admin/users?search=a&search=b', admin], ['/admin/users?role=a&role=b', admin], ['/admin/jobs?status=a&status=b', admin],
    ];
    for (const [path, user] of paths) {
      const { status } = await api('get', path, user);
      expect([path, status < 500]).toEqual([path, true]);
    }
  });

  test('profile fields are checked, and a full profile fits', async () => {
    const user = await candidate();
    const save = (body) => api('patch', '/candidates/profile', user).send(body);
    expect((await save({ links: { portfolio: 'javascript:alert(1)' } })).status).toBe(400);
    expect((await save({ name: { first: 'x' } })).status).toBe(400);
    expect((await save({ skills: Array(200).fill('x') })).status).toBe(400);
    const experience = Array.from({ length: 12 }, (_, i) => ({
      company: `Company ${i}`, title: 'Engineer', startDate: '2020-01-01', endDate: '2021-01-01', description: 'd'.repeat(990),
    }));
    const res = await save({ experience, education: [{ institution: 'IIT', degree: 'BTech', startYear: 2014, endYear: 2018 }] });
    expect(res.status).toBe(200);
    expect(res.body.data.profile.experience).toHaveLength(12);
    expect((await save({ experience: [{ ...experience[0], endDate: '2019-01-01' }] })).status).toBe(400);
  });
});

describe('resume links', () => {
  test('the permanent address of a resume is never sent to a browser', async () => {
    const who = await candidate();
    const owner = await company();
    const sent = await application(who, await job(owner));
    const bodies = [
      (await login(who.email)).body,
      (await api('get', '/auth/me', who)).body,
      (await api('get', '/candidates/profile', who)).body,
      (await api('get', '/candidates/resumes', who)).body,
      (await api('get', '/applications/my', who)).body,
      (await api('get', `/applications/${sent._id}`, owner.user)).body,
      (await api('get', '/applications/company', owner.user)).body,
      (await api('patch', `/applications/${sent._id}/status`, owner.user).send({ status: 'reviewed' })).body,
    ];
    bodies.forEach((body) => expect(body.success).toBe(true));
    expect(JSON.stringify(bodies)).not.toContain('files.test/permanent');
  });

  test('an application without a stored file says so, and its address is never handed out', async () => {
    const who = await candidate();
    const owner = await company();
    const stranger = await company();
    const theJob = await job(owner);
    const empty = await application(who, theJob, { resumePublicId: undefined });
    const full = await application(await candidate(), theJob);

    for (const reader of [who, owner.user]) {
      const res = await api('get', `/applications/${empty._id}/resume`, reader);
      expect(res.status).toBe(404);
      expect(res.body.message).toBe('No resume file is attached to this application.');
      expect(JSON.stringify(res.body)).not.toContain('files.test');
    }
    expect((await api('get', `/applications/${empty._id}/resume`, stranger.user)).status).toBe(403);
    expect((await api('post', '/ai/matches', owner.user).send({ applicationId: empty._id })).status).toBe(404);

    const flags = (body) => Object.fromEntries(body.data.applications.map((a) => [a._id, a.hasResume]));
    const expected = { [empty._id]: false, [full._id]: true };
    expect(flags((await api('get', '/applications/company', owner.user)).body)).toEqual(expected);
    expect(flags((await api('get', `/applications/job/${theJob._id}`, owner.user)).body)).toEqual(expected);
    expect(flags((await api('get', '/applications/my', who)).body)).toEqual({ [empty._id]: false });
    const one = (await api('get', `/applications/${full._id}`, owner.user)).body;
    expect(one.data.application.hasResume).toBe(true);
    expect(JSON.stringify(one)).not.toContain('resumePublicId');
  });

  test('a saved resume without a stored file cannot be downloaded or used to apply', async () => {
    const who = await candidate({ resumes: [{ filename: 'old.pdf', url: 'https://files.test/permanent', isDefault: true }] });
    const theJob = await job(await company());
    const resumeId = who.resumes[0]._id;
    const res = await api('get', `/candidates/resumes/${resumeId}/download`, who);
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toContain('files.test');
    expect((await api('post', `/applications/job/${theJob._id}`, who).send({ resumeId })).status).toBe(404);
  });

  test('only the applicant and the receiving company get a link to a submitted resume', async () => {
    const who = await candidate();
    const owner = await company();
    const sent = await application(who, await job(owner));
    const read = async (user) => (await api('get', `/applications/${sent._id}/resume`, user)).status;
    expect(await read(who)).toBe(200);
    expect(await read(owner.user)).toBe(200);
    expect(await read(await candidate())).toBe(403);
    expect(await read((await company()).user)).toBe(403);
    expect(await read()).toBe(401);
  });

  test('a link to a resume expires after five minutes', async () => {
    const who = await candidate();
    const res = await api('get', `/candidates/resumes/${who.resumes[0]._id}/download`, who);
    const expires = Number(new URL(res.body.data.resumeUrl).searchParams.get('expires_at'));
    const seconds = expires - Date.now() / 1000;
    expect(seconds).toBeGreaterThan(200);
    expect(seconds).toBeLessThan(310);
  });
});

test('every response has a request id, and a safe one from the caller is kept', async () => {
  expect((await request(app).get('/health')).headers['x-request-id']).toMatch(/^[\w-]{8,}$/);
  expect((await request(app).get('/health').set('X-Request-Id', 'trace-12345')).headers['x-request-id']).toBe('trace-12345');
  expect((await request(app).get('/health').set('X-Request-Id', 'a b<script>')).headers['x-request-id']).not.toContain('<');
});
