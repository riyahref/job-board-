/** A salary the employer hid must not reach anyone but the employer and administrators. Requirements: see aiPipeline.test.js. */
const { connect, disconnect } = require('./setup');
const { api, person, candidate, company, job, application, clearLimits } = require('./factories');
const Job = require('../../src/models/Job');

// Values that appear nowhere else, so finding one anywhere in a response is a leak.
const PAY = { min: 4111111, max: 7222222, currency: 'GBP' };
const expectNoSalary = (res) => {
  expect(res.text).not.toMatch(/salary|4111111|7222222|GBP|isVisible/i);
};

let owner, other, admin, asha, hidden, visible, sentHidden, sentVisible;

beforeAll(async () => {
  await connect();
  [owner, other, admin, asha] = [await company(), await company(), await person('admin'), await candidate()];
  hidden = await job(owner, { title: 'Hidden pay engineer', salary: { ...PAY, isVisible: false } });
  visible = await job(owner, { title: 'Open pay engineer', salary: { ...PAY, isVisible: true } });
  sentHidden = await application(asha, hidden);
  sentVisible = await application(asha, visible);
});
afterAll(disconnect);
beforeEach(clearLimits);

describe('the applicant', () => {
  test('does not receive a hidden salary with one application', async () => {
    for (const query of ['', '?isVisible=true&role=admin&fields=salary']) {
      const res = await api('get', `/applications/${sentHidden._id}${query}`, asha);
      expect(res.status).toBe(200);
      expectNoSalary(res);
      // Everything else is still there.
      const { application: body } = res.body.data;
      expect(body).toMatchObject({ _id: sentHidden._id.toString(), status: 'pending', hasResume: true });
      expect(body.job).toMatchObject({ _id: hidden._id.toString(), title: 'Hidden pay engineer', jobType: 'full-time' });
      expect(body.job.location).toBeDefined();
      expect(body.company.name).toBe(owner.doc.name);
      expect(body.candidate.name).toBe(asha.name);
    }
  });

  test('still receives a visible salary', async () => {
    const res = await api('get', `/applications/${sentVisible._id}`, asha);
    expect(res.body.data.application.job.salary).toEqual({ ...PAY, isVisible: true });
  });

  test('receives only visible salaries in the list', async () => {
    const res = await api('get', '/applications/my', asha);
    const [shown, kept] = [visible, hidden].map((j) => res.body.data.applications.find((a) => a.job._id === j._id.toString()));
    expect(shown.job.salary).toEqual({ ...PAY, isVisible: true });
    expect(kept.job.title).toBe('Hidden pay engineer');
    expect(JSON.stringify(kept)).not.toMatch(/salary|4111111|7222222|GBP/i);
  });

  test('does not receive it by applying, or with interviews, notifications and the AI reading of the job', async () => {
    const ben = await candidate();
    const sent = await api('post', `/applications/job/${hidden._id}`, ben).send({ resumeId: ben.resumes[0]._id.toString() });
    expect(sent.status).toBe(201);
    const interview = await api('post', '/interviews', owner.user).send({
      applicationId: sent.body.data.application._id, scheduledAt: new Date(Date.now() + 2 * 864e5).toISOString(), timezone: 'UTC',
    });
    expect(interview.status).toBe(201);
    expectNoSalary(sent);
    const pages = {
      interviews: await api('get', '/interviews', ben), notifications: await api('get', '/notifications', ben),
    };
    expect(pages.interviews.body.data.interviews).toHaveLength(1);
    expect(pages.notifications.body.data.notifications.length).toBeGreaterThan(0);
    Object.values(pages).forEach(expectNoSalary);
    expect((await api('post', `/ai/jobs/${hidden._id}/analyze`, owner.user)).status).toBe(202);
    const reading = await api('get', `/ai/jobs/${hidden._id}/analysis`, ben);
    expect(reading.status).toBe(200);
    expectNoSalary(reading);
  });
});

describe('people who may see it', () => {
  test('the recruiter who owns the job keeps access', async () => {
    const salary = { ...PAY, isVisible: false };
    const one = await api('get', `/applications/${sentHidden._id}`, owner.user);
    expect(one.body.data.application.job.salary).toEqual(salary);
    const mine = await api('get', '/jobs/my/posted', owner.user);
    expect(mine.body.data.jobs.find((j) => j._id === hidden._id.toString()).salary).toEqual(salary);
  });

  test('administrators keep access', async () => {
    const salary = { ...PAY, isVisible: false };
    const one = await api('get', `/applications/${sentHidden._id}`, admin);
    expect(one.body.data.application.job.salary).toEqual(salary);
    const jobs = await api('get', '/admin/jobs', admin);
    expect(jobs.body.data.jobs.find((j) => j._id === hidden._id.toString()).salary).toEqual(salary);
  });
});

describe('everyone else', () => {
  test('is refused the application, without details', async () => {
    const stranger = await candidate();
    for (const [who, status] of [[other.user, 403], [stranger, 403], [undefined, 401]]) {
      const res = await api('get', `/applications/${sentHidden._id}`, who);
      expect(res.status).toBe(status);
      expectNoSalary(res);
    }
    const list = await api('get', `/applications/job/${hidden._id}`, other.user);
    expect(list.status).toBe(403);
    const edit = await api('patch', `/jobs/${hidden._id}`, other.user).send({ salary: { isVisible: true } });
    expect(edit.status).toBe(403);
    expectNoSalary(await api('get', '/jobs/my/posted', other.user));
  });

  test('sees only visible salaries in public job pages, signed in or not', async () => {
    for (const who of [undefined, asha, other.user]) {
      const one = await api('get', `/jobs/${hidden._id}`, who);
      expect(one.status).toBe(200);
      expectNoSalary(one);
      expect((await api('get', `/jobs/${visible._id}`, who)).body.data.job.salary).toEqual({ ...PAY, isVisible: true });
      for (const path of ['/jobs', `/jobs/company/${owner.doc._id}`]) {
        const { jobs } = (await api('get', path, who)).body.data;
        expect(jobs.find((j) => j._id === visible._id.toString()).salary).toEqual({ ...PAY, isVisible: true });
        expect(JSON.stringify(jobs.find((j) => j._id === hidden._id.toString()))).not.toMatch(/salary|4111111|GBP/i);
      }
    }
    const found = (await api('get', '/jobs/smart-search?q=Hidden%20pay%20engineer')).body.data.results;
    const result = found.find((r) => r.job._id === hidden._id.toString());
    expect(result).toBeDefined();
    expect(JSON.stringify(result)).not.toMatch(/salary|4111111|GBP/i);
  });

  test('cannot work it out by filtering or sorting', async () => {
    for (const query of ['minSalary=1', 'maxSalary=9000000', 'sort=salary.min', 'sort=-salary.max']) {
      const { jobs } = (await api('get', `/jobs?${query}`)).body.data;
      const ids = jobs.map((j) => j._id);
      expect(ids).toContain(visible._id.toString());
      expect(ids).not.toContain(hidden._id.toString());
    }
  });
});

describe('changing the setting', () => {
  test('hiding a salary removes it at once, also from cached pages', async () => {
    const post = await job(owner, { title: 'Changing engineer', salary: { ...PAY, isVisible: true } });
    const sent = await application(asha, post);
    const paths = [`/jobs/${post._id}`, '/jobs', `/jobs/company/${owner.doc._id}`];
    for (const path of paths) expect((await api('get', path)).text).toMatch(/4111111/);

    expect((await api('patch', `/jobs/${post._id}`, owner.user).send({ salary: { isVisible: false } })).status).toBe(200);
    expectNoSalary(await api('get', `/applications/${sent._id}`, asha));
    expectNoSalary(await api('get', `/jobs/${post._id}`));
    for (const path of paths.slice(1)) {
      const { jobs } = (await api('get', path)).body.data;
      expect(jobs.find((j) => j._id === post._id.toString()).salary).toBeUndefined();
    }
  });

  test('a job without the setting follows the schema default, which is visible', async () => {
    const post = await job(owner, { title: 'Old engineer', salary: PAY });
    await Job.collection.updateOne({ _id: post._id }, { $unset: { 'salary.isVisible': '' } });
    const sent = await application(asha, post);
    expect((await api('get', `/applications/${sent._id}`, asha)).body.data.application.job.salary).toEqual({ ...PAY, isVisible: true });
    expect((await api('get', `/jobs/${post._id}`)).body.data.job.salary).toEqual({ ...PAY, isVisible: true });
  });
});
