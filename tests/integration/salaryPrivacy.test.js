/** The same rule as tests/live/salaryPrivacy.test.js, with real models and routes but no database. */
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key-for-salary';
process.env.JWT_EXPIRES_IN = '1h';

const request = require('supertest');

jest.mock('../../src/config/redis', () => ({
  status: 'ready',
  get: jest.fn().mockResolvedValue(null),
  setex: jest.fn().mockResolvedValue('OK'),
  del: jest.fn().mockResolvedValue(1),
  incr: jest.fn().mockResolvedValue(1),
  pexpire: jest.fn().mockResolvedValue(1),
  pttl: jest.fn().mockResolvedValue(900000),
  decr: jest.fn().mockResolvedValue(0),
  scanStream: jest.fn(),
  on: jest.fn(),
  quit: jest.fn().mockResolvedValue('OK'),
}));
jest.mock('../../src/queues/aiQueue', () => ({
  getAIQueue: () => ({ add: jest.fn() }), startAIWorker: jest.fn(), stopAIQueue: jest.fn(),
}));

const app = require('../../src/app');
const User = require('../../src/models/User');
const Company = require('../../src/models/Company');
const Job = require('../../src/models/Job');
const Application = require('../../src/models/Application');
const { signToken } = require('../../src/utils/jwt');

const PAY = { min: 4111111, max: 7222222, currency: 'GBP' };
const LEAK = /salary|4111111|7222222|GBP|isVisible/i;

/** A query that gives `result` after any chain of calls. */
const query = (result) =>
  new Proxy({}, { get: (_, key, self) => (key === 'then' ? (ok, no) => Promise.resolve(result).then(ok, no) : () => self) });

const user = (role) => new User({ name: `A ${role}`, email: `${role}@test.com`, role });
const [asha, recruiter, stranger, admin] = ['candidate', 'company', 'company', 'admin'].map(user);
const company = new Company({ user: recruiter._id, name: 'Acme' });

const applicationFor = (isVisible) =>
  new Application({
    candidate: asha, company, resumeUrl: 'https://files.test/x', resumePublicId: 'x',
    job: new Job({ title: 'Engineer', jobType: 'full-time', company: company._id, postedBy: recruiter._id, salary: { ...PAY, isVisible } }),
  });

const get = (path, who) => {
  jest.spyOn(User, 'findById').mockImplementation(() => query(who));
  jest.spyOn(Company, 'findOne').mockImplementation(() => query(company));
  return request(app).get(`/api/v1${path}`).set('Authorization', `Bearer ${signToken(who._id.toString(), who.role)}`);
};
const getOne = (application, who) => {
  jest.spyOn(Application, 'findById').mockImplementation(() => query(application));
  return get(`/applications/${application._id}`, who);
};

afterEach(() => jest.restoreAllMocks());

test('an applicant never receives a hidden salary with an application', async () => {
  const res = await getOne(applicationFor(false), asha);
  expect(res.status).toBe(200);
  expect(res.body.data.application.job.title).toBe('Engineer');
  expect(res.text).not.toMatch(LEAK);
});

test('an applicant still receives a visible salary', async () => {
  const res = await getOne(applicationFor(true), asha);
  expect(res.body.data.application.job.salary).toEqual({ ...PAY, isVisible: true });
});

test('the owning recruiter and administrators receive a hidden salary', async () => {
  for (const who of [recruiter, admin]) {
    const res = await getOne(applicationFor(false), who);
    expect(res.status).toBe(200);
    expect(res.body.data.application.job.salary).toEqual({ ...PAY, isVisible: false });
  }
});

test('another recruiter is refused, without details', async () => {
  const res = await getOne(applicationFor(false), stranger);
  expect(res.status).toBe(403);
  expect(res.text).not.toMatch(LEAK);
});

test('the list of applications leaves out hidden salaries only', async () => {
  jest.spyOn(Application, 'find').mockImplementation(() => query([applicationFor(false), applicationFor(true)]));
  jest.spyOn(Application, 'countDocuments').mockResolvedValue(2);
  const { applications } = (await get('/applications/my', asha)).body.data;
  expect(JSON.stringify(applications[0])).not.toMatch(LEAK);
  expect(applications[1].job.salary).toEqual({ ...PAY, isVisible: true });
});

test('a public job page leaves out a hidden salary and keeps a visible one', async () => {
  for (const isVisible of [false, true]) {
    const { job } = applicationFor(isVisible);
    jest.spyOn(Job, 'findById').mockImplementation(() => query(job));
    const res = await request(app).get(`/api/v1/jobs/${job._id}`);
    expect(res.status).toBe(200);
    if (isVisible) expect(res.body.data.job.salary).toEqual({ ...PAY, isVisible: true });
    else expect(res.text).not.toMatch(LEAK);
  }
});
