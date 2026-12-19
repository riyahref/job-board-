/** Shared builders for the live tests. Require after ./setup. */
const mailServer = require('./mail');
const request = require('supertest');
const app = require('../../src/app');
const redis = require('../../src/config/redis');
const { signToken } = require('../../src/utils/jwt');
const User = require('../../src/models/User');
const Company = require('../../src/models/Company');
const Job = require('../../src/models/Job');
const Application = require('../../src/models/Application');

const PASSWORD = 'password123';
const DAY = 864e5;
let n = 0;

const api = (method, path, user) => {
  const r = request(app)[method](`/api/v1${path}`);
  return user ? r.set('Authorization', `Bearer ${signToken(user._id.toString(), user.role)}`) : r;
};

const person = (role, fields = {}) => {
  n += 1;
  return User.create({ name: `${role} ${n}`, email: `${role}${n}@test.com`, password: PASSWORD, role, ...fields });
};

const candidate = (fields = {}) =>
  person('candidate', {
    resumes: [{ filename: 'r.pdf', url: 'https://files.test/permanent', publicId: `file-${n + 1}`, isDefault: true }],
    resumeUrl: 'https://files.test/permanent',
    ...fields,
  });

const company = async (fields = {}) => {
  const user = await person('company');
  const doc = await Company.create({
    user: user._id, name: `Company ${n}`, description: 'A company used in live tests.', industry: 'Technology',
    isVerified: true, verificationStatus: 'approved', ...fields,
  });
  return { user, doc };
};

const jobBody = (fields = {}) => ({
  title: 'Backend Engineer',
  description: 'Help us run payments for small shops, from design to production, with a small team.',
  requirements: ['Python', 'PostgreSQL'], jobType: 'full-time', experienceLevel: 'mid',
  applicationDeadline: new Date(Date.now() + DAY * 30), ...fields,
});
const job = ({ user, doc }, fields) => Job.create({ ...jobBody(fields), company: doc._id, postedBy: user._id });

const application = (who, theJob, fields = {}) =>
  Application.create({
    job: theJob._id, candidate: who._id, company: theJob.company, resumeUrl: 'https://files.test/permanent',
    resumePublicId: who.resumes[0].publicId, statusHistory: [{ status: 'pending' }], ...fields,
  });

const clearLimits = async () => {
  const keys = await redis.keys('rl:*');
  if (keys.length) await redis.del(...keys);
};

module.exports = { PASSWORD, DAY, api, person, candidate, company, job, jobBody, application, clearLimits, mailServer };
