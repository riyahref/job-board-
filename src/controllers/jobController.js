const Job        = require('../models/Job');
const Company    = require('../models/Company');
const catchAsync = require('../utils/catchAsync');
const AppError   = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

// ─── CREATE job ────────────────────────────────────────────
exports.createJob = catchAsync(async (req, res, next) => {
  // Company user must have a profile first
  const company = await Company.findOne({ user: req.user.userId });
  if (!company) {
    return next(
      new AppError('You must create a company profile before posting jobs.', 400)
    );
  }

  const job = await Job.create({
    ...req.body,
    company:  company._id,
    postedBy: req.user.userId,
  });

  sendSuccess(res, { job }, 201);
});

// ─── GET all jobs with search + filter + pagination ────────
exports.getAllJobs = catchAsync(async (req, res, next) => {
  const {
    search, jobType, experienceLevel,
    city, minSalary, maxSalary,
    page = 1, limit = 10, sort = '-createdAt',
  } = req.query;

  // Build the filter object dynamically
  const filter = { status: 'active' };

  // Text search across title, description, skills
  if (search) {
    filter.$text = { $search: search };
  }

  if (jobType)          filter.jobType = jobType;
  if (experienceLevel)  filter.experienceLevel = experienceLevel;
  if (city)             filter['location.city'] = new RegExp(city, 'i');

  // Salary range filter
  if (minSalary) filter['salary.min'] = { $gte: Number(minSalary) };
  if (maxSalary) filter['salary.max'] = { $lte: Number(maxSalary) };

  // Pagination
  const pageNum  = Math.max(1, parseInt(page));
  const limitNum = Math.min(50, Math.max(1, parseInt(limit)));
  const skip     = (pageNum - 1) * limitNum;

  // Run query and count in parallel (faster)
  const [jobs, total] = await Promise.all([
    Job.find(filter)
      .populate('company', 'name logoUrl location isVerified')
      .sort(sort)
      .skip(skip)
      .limit(limitNum),
    Job.countDocuments(filter),
  ]);

  sendSuccess(res, { jobs }, 200, {
    total,
    page:       pageNum,
    limit:      limitNum,
    totalPages: Math.ceil(total / limitNum),
    hasNext:    pageNum < Math.ceil(total / limitNum),
    hasPrev:    pageNum > 1,
  });
});

// ─── GET single job ────────────────────────────────────────
exports.getJob = catchAsync(async (req, res, next) => {
  const job = await Job.findById(req.params.id)
    .populate('company', 'name description logoUrl location website isVerified')
    .populate('postedBy', 'name');

  if (!job) {
    return next(new AppError('Job not found.', 404));
  }

  sendSuccess(res, { job });
});

// ─── GET jobs by company ───────────────────────────────────
exports.getCompanyJobs = catchAsync(async (req, res, next) => {
  const jobs = await Job.find({ company: req.params.companyId })
    .sort('-createdAt');

  sendSuccess(res, {
    count: jobs.length,
    jobs,
  });
});

// ─── GET my posted jobs ────────────────────────────────────
exports.getMyJobs = catchAsync(async (req, res, next) => {
  const jobs = await Job.find({ postedBy: req.user.userId })
    .sort('-createdAt');

  sendSuccess(res, {
    count: jobs.length,
    jobs,
  });
});

// ─── UPDATE job ────────────────────────────────────────────
exports.updateJob = catchAsync(async (req, res, next) => {
  let job = await Job.findById(req.params.id);

  if (!job) {
    return next(new AppError('Job not found.', 404));
  }

  // Ownership check
  const isOwner = job.postedBy.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(new AppError('You are not authorized to update this job.', 403));
  }

  job = await Job.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );

  sendSuccess(res, { job });
});

// ─── DELETE job ────────────────────────────────────────────
exports.deleteJob = catchAsync(async (req, res, next) => {
  const job = await Job.findById(req.params.id);

  if (!job) {
    return next(new AppError('Job not found.', 404));
  }

  const isOwner = job.postedBy.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(new AppError('You are not authorized to delete this job.', 403));
  }

  await Job.findByIdAndDelete(req.params.id);

  sendSuccess(res, null, 204);
});