/**
 * The public demo: shared accounts that anyone may open when DEMO_MODE is "true". scripts/seed-demo.js creates them.
 *
 * Whoever opens one sees what the visitor before them did, so visitors can neither write text nor add files.
 * Demo accounts and real people never meet: see also applyToJob and findAuthorizedResumes.
 */
const Application = require('../models/Application');
const Company = require('../models/Company');
const Interview = require('../models/Interview');
const Job = require('../models/Job');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { withdraw } = require('./applications');

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** ".invalid" is reserved: no email can ever arrive there, and nobody can register such an address. */
const DEMO_DOMAIN = 'demo.hirelens.invalid';
const DEMO_EMAILS = { candidate: `candidate@${DEMO_DOMAIN}`, company: `recruiter@${DEMO_DOMAIN}` };
const DEMO_REFUSAL = 'This is a shared demo account, so this is turned off. Create your own free account to use it.';

const isDemoMode = () => process.env.DEMO_MODE === 'true';

const hasNoNotes = (req) => !req.body?.note && !req.body?.companyNotes;

/** Everything a demo account may change. A new route is refused until it is added here. */
const ALLOWED = [
  ['POST', /^\/applications\/job\/\w+$/], // The controller refuses files and cover letters.
  ['DELETE', /^\/applications\/\w+\/withdraw$/],
  ['PATCH', /^\/applications\/\w+\/status$/, hasNoNotes],
  ['PATCH', /^\/notifications\/(read-all|\w+\/read)$/],
  ['POST', /^\/ai\/(matches|matches\/\w+\/explanation|career-advice|resumes\/\w+\/process|jobs\/\w+\/analyze)$/],
  ['POST', /^\/ai\/ats(\/advice)?$/], // The file is read once and not stored, so the next visitor cannot see it.
  ['POST', /^\/talent\/search$/],
];

const mayDemo = (req) => {
  if (['GET', 'HEAD'].includes(req.method)) return true;
  const path = req.originalUrl.split('?')[0].replace(/^\/api\/v1/, '').replace(/\/$/, '');
  return ALLOWED.some(([method, pattern, check]) => method === req.method && pattern.test(path) && (!check || check(req)));
};

/** Undo what visitors did more than `age` ago, and keep dates in the future. Touches demo records only. */
async function tidyDemo({ age = HOUR } = {}) {
  const [users, companies] = await Promise.all([
    User.find({ isDemo: true }).distinct('_id'),
    Company.find({ isDemo: true }).distinct('_id'),
  ]);
  if (!users.length) return;
  const now = Date.now();
  const before = new Date(now - age);

  const sent = Application.find({ candidate: { $in: users }, demoSeed: null, createdAt: { $lte: before } });
  for (const application of await sent.select('+resumePublicId')) await withdraw(application);

  const decided = Application.find({ candidate: { $in: users }, demoSeed: { $ne: null }, statusUpdatedAt: { $lte: before } });
  for (const { _id, status, demoSeed } of await decided.select('+demoSeed')) {
    if (status === demoSeed.status) continue;
    await Application.updateOne(
      { _id, status },
      { $set: { status: demoSeed.status }, $push: { statusHistory: { $each: [], $slice: demoSeed.steps } } }
    );
  }

  await Interview.updateMany(
    { company: { $in: companies }, $or: [{ status: 'cancelled', updatedAt: { $lte: before } }, { scheduledAt: { $lt: now + DAY } }] },
    { $set: { status: 'scheduled', scheduledAt: new Date(now + 4 * DAY) }, $unset: { cancellationReason: 1 } }
  );
  await Job.updateMany(
    { company: { $in: companies }, applicationDeadline: { $lt: now + 30 * DAY } },
    { $set: { status: 'active', applicationDeadline: new Date(now + 120 * DAY) } }
  );
  await Notification.deleteMany({ user: { $in: users }, createdAt: { $lte: before }, 'metadata.demoSeed': { $ne: true } });
  await Notification.updateMany({ user: { $in: users }, readAt: { $lte: before } }, { isRead: false, readAt: null });
}

module.exports = { DEMO_DOMAIN, DEMO_EMAILS, DEMO_REFUSAL, isDemoMode, mayDemo, tidyDemo };
