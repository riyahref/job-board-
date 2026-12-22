#!/usr/bin/env node
/**
 * Create or refresh the public demo: invented companies, jobs, candidates and applications.
 *
 *   node scripts/seed-demo.js           only say what would be written, and where
 *   node scripts/seed-demo.js --apply   write it
 *
 * Safe to repeat. It changes only records marked `isDemo`, and stops if another account uses one of the addresses.
 * Resume files need the CLOUDINARY_* settings. Without them everything else is written; run it again once they are set.
 * A running API analyses the jobs and resumes by itself, shortly after its start and every hour.
 */
if (require.main === module) {
  require('dotenv').config({ quiet: true }); // Before the modules below, which read it as they load.
  require('../src/config/network');
}
const crypto = require('crypto');
const mongoose = require('mongoose');
const cloudinary = require('../src/config/cloudinary');
const Application = require('../src/models/Application');
const Company = require('../src/models/Company');
const Interview = require('../src/models/Interview');
const Job = require('../src/models/Job');
const Notification = require('../src/models/Notification');
const User = require('../src/models/User');
const { uploadResumeToPrivateStorage } = require('../src/middleware/upload');
const { purgeResume, releaseResumeFile } = require('../src/services/aiAnalysis');
const { DEMO_DOMAIN, DEMO_EMAILS, tidyDemo } = require('../src/services/demo');
const companies = require('./demo/companies');
const makePdf = require('./demo/pdf');
const people = require('./demo/people');

const DAY = 864e5;
const NOT_STORED = `https://${DEMO_DOMAIN}/not-stored`;
const ago = (days) => new Date(Date.now() - days * DAY);
const place = ([city, state]) => ({ city, state, country: 'India' });
const monthOf = (value) =>
  value ? new Date(`${value}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : 'Present';

// What a person went through before the status they have now.
const STEPS = {
  pending: [], reviewed: ['reviewed'], shortlisted: ['reviewed', 'shortlisted'], rejected: ['reviewed', 'rejected'],
  interview_scheduled: ['shortlisted', 'interview_scheduled'], accepted: ['shortlisted', 'interview_scheduled', 'accepted'],
};

function resumeText(p) {
  const bullets = (list) => list.map((b) => `- ${b}`);
  return [
    `# ${p.name}`, '', p.headline, `${p.city}, ${p.state}, India`, '', '## SUMMARY', p.summary, '', '## SKILLS', p.skills.join(', '), '',
    ...(p.experience.length ? ['## EXPERIENCE'] : []),
    ...p.experience.flatMap((e) => [`${e.title}, ${e.company}`, `${monthOf(e.start)} - ${monthOf(e.end)}`, ...bullets(e.bullets), '']),
    ...(p.projects.length ? ['## PROJECTS'] : []),
    ...p.projects.flatMap((x) => [x.name, ...bullets(x.bullets), '']),
    '## EDUCATION', ...p.education.map((e) => `${e.degree} in ${e.field}, ${e.institution}, ${e.startYear} - ${e.endYear}`),
    '', '', 'Sample resume of an invented person, made for the HireLens demo.',
  ].join('\n');
}

/** Create the document or bring it up to date. `created` holds what only a new one gets. */
async function upsert(Model, filter, fields, created = {}, select = '') {
  const doc = (await Model.findOne(filter).select(select)) || new Model({ ...filter, ...created });
  doc.set(fields);
  return doc.save();
}

async function saveUser(email, fields) {
  const existing = await User.findOne({ email }).select('isDemo');
  if (existing && !existing.isDemo) throw new Error(`An account that is not part of the demo uses ${email}.`);
  // Nobody ever learns this password: the demo opens without one.
  const password = crypto.randomBytes(32).toString('hex');
  return upsert(User, { email }, { ...fields, isDemo: true, isActive: true, isEmailVerified: true }, { password }, '+resumes.publicId');
}

/** Same content, same name: repeating the script neither uploads twice nor leaves files behind. */
async function saveResume(user, person) {
  const pdf = makePdf(resumeText(person));
  const name = `demo-${person.key}-${crypto.createHash('sha256').update(pdf).digest('hex').slice(0, 12)}`;
  const current = user.resumes[0];
  if (current?.publicId?.endsWith(name)) return null;

  const { url, publicId } = await uploadResumeToPrivateStorage(pdf, name);
  user.resumes = [{ filename: `${person.name.replace(' ', '-')}-resume.pdf`, url, publicId, size: pdf.length, isDefault: true }];
  user.resumeUrl = url;
  await user.save();
  if (current) await purgeResume({ userId: user._id, resumeId: current._id });
  return current?.publicId || null;
}

const notify = (user, key, type, title, message, createdAt, metadata = {}) =>
  upsert(Notification, { dedupeKey: `demo:${key}` }, { user, type, title, message, metadata: { ...metadata, demoSeed: true } }, { createdAt });

async function saveApplication({ user, person, job, company, status, days }) {
  const steps = ['pending', ...STEPS[status]];
  const at = (i) => ago(days - (days / steps.length) * i); // Spread between the day they applied and today.
  const resume = user.resumes[0];
  const existing = await Application.findOne({ job: job._id, candidate: user._id }).select('+resumePublicId');
  if (existing && existing.resumePublicId !== resume?.publicId) await purgeResume({ userId: user._id, resumeId: existing._id });
  const application = await upsert(
    Application,
    { job: job._id, candidate: user._id },
    {
      company: company._id, status, resumeUrl: resume?.url || NOT_STORED, resumePublicId: resume?.publicId,
      demoSeed: { status, steps: steps.length },
      statusHistory: steps.map((s, i) => ({ status: s, changedBy: i ? company.user : user._id, changedAt: at(i), note: i ? undefined : 'Application submitted' })),
    },
    { createdAt: at(0) },
    '+resumePublicId +demoSeed'
  );
  const metadata = { applicationId: application._id, jobId: job._id };
  const key = `${person.key}:${job._id}`;
  if (person === people[0] && status !== 'pending') {
    await notify(user._id, `status:${key}`, 'application_status_changed', 'Application Status Updated',
      `Your application status for ${job.title} is now ${status.replace(/_/g, ' ')}.`, at(steps.length - 1), metadata);
  }
  if (company.isMain) {
    await notify(company.user, `received:${key}`, 'recruiter_activity', 'New Application Received',
      `A new candidate applied for ${job.title}.`, at(0), metadata);
  }
  if (status === 'interview_scheduled') {
    const scheduledAt = new Date(Date.now() + (3 + (days % 3)) * DAY);
    scheduledAt.setUTCHours(5, 30, 0, 0); // 11:00 in India
    await upsert(Interview, { application: application._id }, {
      job: job._id, company: company._id, candidate: user._id, scheduledBy: company.user, status: 'scheduled', scheduledAt,
      timezone: 'Asia/Kolkata', type: 'video', locationOrLink: `https://${DEMO_DOMAIN}/interview`, notes: 'A sample interview from the demo.',
    });
  }
}

const planned = () => ({
  companies: companies.length,
  jobs: companies.flatMap((c) => c.jobs).length,
  candidates: people.length,
  applications: people.flatMap((p) => p.applications).length,
});

async function seedDemo() {
  const storage = cloudinary.isStorageConfigured();
  const byKey = new Map();
  let age = 0;
  for (const [index, data] of companies.entries()) {
    const isMain = index === 0;
    const user = await saveUser(isMain ? DEMO_EMAILS.company : `${data.key}@${DEMO_DOMAIN}`, { name: data.recruiter, role: 'company' });
    const company = await upsert(Company, { user: user._id }, {
      name: data.name, description: `${data.description} An invented company, made for the HireLens demo.`, industry: data.industry,
      size: data.size, location: place(data.location), isDemo: true, isDeleted: false, deletedAt: null,
      isVerified: true, verificationStatus: 'approved', // Talent search needs it. The website shows "Sample" instead.
    });
    const jobs = new Map();
    for (const [i, fields] of data.jobs.entries()) {
      age = index + i * 3 + 1; // So that the newest jobs come from different companies.
      jobs.set(fields.title, await upsert(Job, { company: company._id, title: fields.title }, {
        ...fields, postedBy: user._id, status: 'active', isModerated: false, applicationDeadline: new Date(Date.now() + 120 * DAY),
      }, { createdAt: ago(age) }));
    }
    byKey.set(data.key, { company: { _id: company._id, user: user._id, isMain }, jobs });
  }

  const replaced = [];
  for (const [index, person] of people.entries()) {
    const user = await saveUser(index === 0 ? DEMO_EMAILS.candidate : `${person.key}@${DEMO_DOMAIN}`, {
      name: person.name, role: 'candidate', headline: person.headline, bio: `${person.summary} An invented person, made for the HireLens demo.`,
      skills: person.skills, location: place([person.city, person.state]), education: person.education,
      experience: person.experience.map((e) => ({
        title: e.title, company: e.company, startDate: `${e.start}-01`, endDate: e.end ? `${e.end}-01` : undefined, isCurrent: !e.end,
        description: e.bullets.join('. '),
      })),
      talentDiscovery: { isDiscoverable: Boolean(person.isDiscoverable), consentedAt: person.isDiscoverable ? new Date() : null },
    });
    if (storage) replaced.push(await saveResume(user, person));
    for (const [companyKey, title, status, days] of person.applications) {
      const { company, jobs } = byKey.get(companyKey);
      await saveApplication({ user, person, company, status, days, job: jobs.get(title) });
    }
  }
  await tidyDemo({ age: 0 });
  // Last, when nothing refers to them any more.
  for (const file of replaced) await releaseResumeFile(file);
  for (const { jobs } of byKey.values()) {
    for (const job of jobs.values()) {
      await Job.updateOne({ _id: job._id }, { totalApplications: await Application.countDocuments({ job: job._id }) });
    }
  }
  return { ...planned(), resumeFiles: storage ? people.length : 0 };
}

module.exports = { seedDemo, planned, resumeText };

if (require.main === module) {
  const apply = process.argv.includes('--apply');
  const print = (text) => process.stdout.write(`${text}\n`);
  mongoose
    .connect(process.env.MONGO_URI)
    .then(async () => {
      const { host, name } = mongoose.connection;
      print(`Database: ${name} on ${host}`);
      if (!cloudinary.isStorageConfigured()) print('No CLOUDINARY_* settings: the resume files are left out.');
      const counts = apply ? await seedDemo() : planned();
      print(`${apply ? 'Written' : 'Would write (run with --apply)'}: ${JSON.stringify(counts)}`);
    })
    .catch((err) => {
      process.stderr.write(`Stopped: ${err.message}\n`);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}
