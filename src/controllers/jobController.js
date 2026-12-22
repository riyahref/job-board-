const Job = require('../models/Job');
const Company = require('../models/Company');
const Application = require('../models/Application');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { findPage } = require('../utils/paging');
const { escapeRegex } = require('../utils/rules');
const { isSalaryOrdered } = require('../validators/jobValidator');
const { invalidateCache } = require('../middleware/cache');
const { purgeJob } = require('../services/aiAnalysis');
const { enqueueJobAnalysis, inBackground } = require('../services/aiJobs');

const JOB_LISTS = ['cache:/api/v1/jobs*'];

// ─── CREATE job ────────────────────────────────────────────
exports.createJob = catchAsync(async (req, res, next) => {
  // Company user must have a profile first
  const company = await Company.findOne({ user: req.user.userId, isDeleted: { $ne: true } });
  if (!company) {
    return next(new AppError('You must create a company profile before posting jobs.', 400));
  }

  const {
    title, description, requirements, skills, jobType, experienceLevel, salary, location, applicationDeadline, status,
  } = req.body;

  const job = await Job.create({
    title, description, requirements, skills, jobType, experienceLevel, salary, location, applicationDeadline, status,
    company: company._id,
    postedBy: req.user.userId,
  });

  await invalidateCache(JOB_LISTS);
  inBackground('job analysis', () => enqueueJobAnalysis(job));

  sendSuccess(res, { job }, 201);
});

// ─── GET all jobs with search + filter + pagination ────────
exports.getAllJobs = catchAsync(async (req, res) => {
  const { search, jobType, experienceLevel, city, isRemote, skills, minSalary, maxSalary, sort } = req.query;

  // Jobs are closed once a day, so leave out those whose deadline passed since.
  const filter = { status: 'active', applicationDeadline: { $gt: new Date() } };

  if (search) filter.$text = { $search: search };
  if (jobType) filter.jobType = jobType;
  if (experienceLevel) filter.experienceLevel = experienceLevel;
  if (city) filter['location.city'] = new RegExp(escapeRegex(city), 'i');
  if (isRemote === 'true') filter['location.isRemote'] = true;
  if (skills) {
    const skillList = skills.split(',').map((s) => s.trim()).filter(Boolean);
    if (skillList.length > 0) filter.skills = { $in: skillList };
  }
  if (minSalary !== undefined) filter['salary.min'] = { $gte: minSalary };
  if (maxSalary !== undefined) filter['salary.max'] = { $lte: maxSalary };
  // Finding a job by salary would reveal one the employer chose to hide.
  if (minSalary !== undefined || maxSalary !== undefined || sort.includes('salary')) {
    filter['salary.isVisible'] = { $ne: false };
  }

  const { items, meta } = await findPage(
    Job, filter, req.query, (q) => q.populate('company', 'name logoUrl location isVerified isDemo'), sort
  );
  sendSuccess(res, { jobs: items.map((job) => job.toPublic()) }, 200, meta);
});

// ─── GET single job ────────────────────────────────────────
exports.getJob = catchAsync(async (req, res, next) => {
  const job = await Job.findById(req.params.id)
    .populate('company', 'name description logoUrl location website isVerified isDemo')
    .populate('postedBy', 'name');

  // Public and cached, so drafts look like missing jobs. Owners see theirs in /my/posted.
  if (!job || job.status === 'draft') {
    return next(new AppError('Job not found.', 404));
  }

  sendSuccess(res, { job: job.toPublic() });
});

// ─── GET jobs by company ───────────────────────────────────
exports.getCompanyJobs = catchAsync(async (req, res) => {
  const { items, meta } = await findPage(Job, { company: req.params.companyId, status: { $ne: 'draft' } }, req.query);
  sendSuccess(res, { count: items.length, jobs: items.map((job) => job.toPublic()) }, 200, meta);
});

// ─── GET my posted jobs ────────────────────────────────────
exports.getMyJobs = catchAsync(async (req, res) => {
  const { items, meta } = await findPage(Job, { postedBy: req.user.userId }, req.query);
  sendSuccess(res, { count: items.length, jobs: items }, 200, meta);
});

const findOwnJob = async (req, action) => {
  const job = await Job.findById(req.params.id);
  if (!job) throw new AppError('Job not found.', 404);
  if (job.postedBy.toString() !== req.user.userId && req.user.role !== 'admin') {
    throw new AppError(`You are not authorized to ${action} this job.`, 403);
  }
  return job;
};

// ─── UPDATE job ────────────────────────────────────────────
exports.updateJob = catchAsync(async (req, res, next) => {
  const job = await findOwnJob(req, 'update');
  const changes = { ...req.body };
  const isAdmin = req.user.role === 'admin';

  if (changes.status === 'active') {
    if (job.isModerated && !isAdmin) {
      return next(new AppError('An administrator took this job offline, so only an administrator can reactivate it.', 403));
    }
    if ((changes.applicationDeadline || job.applicationDeadline) <= new Date()) {
      return next(new AppError('The application deadline has passed. Set a new one to reactivate this job.', 400));
    }
    changes.isModerated = false;
  }
  if (changes.status === 'draft' && (await Application.exists({ job: job._id }))) {
    return next(new AppError('This job already has applicants, so it cannot become a draft. Pause or close it instead.', 400));
  }
  // Fields that are not sent keep their values; otherwise a hidden salary would become visible.
  if (changes.salary) {
    changes.salary = { ...job.toObject().salary, ...changes.salary };
    if (!isSalaryOrdered(changes.salary)) {
      return next(new AppError('The minimum salary cannot be above the maximum.', 400));
    }
  }
  if (changes.location) changes.location = { ...job.toObject().location, ...changes.location };

  const updated = await Job.findByIdAndUpdate(job._id, changes, { returnDocument: 'after', runValidators: true });

  await invalidateCache(JOB_LISTS);
  inBackground('job analysis', () => enqueueJobAnalysis(updated));

  sendSuccess(res, { job: updated });
});

// ─── DELETE job ────────────────────────────────────────────
exports.deleteJob = catchAsync(async (req, res, next) => {
  const job = await findOwnJob(req, 'delete');

  // Candidates would lose the record of what they applied for.
  if (await Application.exists({ job: job._id })) {
    return next(new AppError('This job has applicants, so it cannot be deleted. Close it instead.', 409));
  }

  await purgeJob(req.params.id);
  await Job.findByIdAndDelete(req.params.id);
  await purgeJob(req.params.id); // Again, for work that finished in between.
  await invalidateCache(JOB_LISTS);

  sendSuccess(res, null, 204);
});
