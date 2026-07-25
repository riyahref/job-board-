const Application = require('../models/Application');
const Job         = require('../models/Job');
const Company     = require('../models/Company');
const catchAsync  = require('../utils/catchAsync');
const AppError    = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const {
  sendApplicationConfirmation,
  sendStatusUpdateEmail,
} = require('../utils/email');
const User = require('../models/User');

// ─── APPLY TO JOB ──────────────────────────────────────────
exports.applyToJob = catchAsync(async (req, res, next) => {
  const { id: jobId } = req.params;
  const candidateId   = req.user.userId;

  // 1. Check job exists and is active
  const job = await Job.findById(jobId);
  if (!job) {
    return next(new AppError('Job not found.', 404));
  }
  if (job.status !== 'active') {
    return next(new AppError('This job is no longer accepting applications.', 400));
  }
  if (job.applicationDeadline < new Date()) {
    return next(new AppError('The application deadline for this job has passed.', 400));
  }

  // 2. Check for duplicate application
  const existingApplication = await Application.findOne({
    job: jobId,
    candidate: candidateId,
  });
  if (existingApplication) {
    return next(new AppError('You have already applied to this job.', 409));
  }

  // 3. Get company for this job (store on application)
  const company = await Company.findById(job.company);
  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  // 4. Create application
  const application = await Application.create({
    job:         jobId,
    candidate:   candidateId,
    company:     job.company,
    resumeUrl:   req.body.resumeUrl,
    coverLetter: req.body.coverLetter,
  });

  // 5. Increment job's application counter
  await Job.findByIdAndUpdate(jobId, {
    $inc: { totalApplications: 1 },
  });

  // Send confirmation email (non-blocking)
try {
  const candidate = await User.findById(candidateId).select('name email');
  await sendApplicationConfirmation({
    candidateName:  candidate.name,
    candidateEmail: candidate.email,
    jobTitle:       job.title,
    companyName:    company.name,
  });
} catch (emailError) {
  // Email failure should NOT fail the API response
  console.error('Email send failed:', emailError.message);
}

sendSuccess(res, { application }, 201);

  sendSuccess(res, { application }, 201);
});

// ─── GET MY APPLICATIONS (candidate) ──────────────────────
exports.getMyApplications = catchAsync(async (req, res, next) => {
  const applications = await Application.find({
    candidate: req.user.userId,
  })
    .populate('job', 'title jobType location salary status')
    .populate('company', 'name logoUrl')
    .sort('-createdAt');

  sendSuccess(res, {
    count: applications.length,
    applications,
  });
});

// ─── GET APPLICATIONS FOR A JOB (company) ─────────────────
exports.getJobApplications = catchAsync(async (req, res, next) => {
  const { jobId } = req.params;

  // Verify the job belongs to this company
  const job = await Job.findById(jobId);
  if (!job) {
    return next(new AppError('Job not found.', 404));
  }

  const isOwner = job.postedBy.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(
      new AppError('You can only view applications for your own jobs.', 403)
    );
  }

  const applications = await Application.find({ job: jobId })
    .populate('candidate', 'name email skills bio')
    .sort('-createdAt');

  sendSuccess(res, {
    count: applications.length,
    applications,
  });
});

// ─── GET ALL APPLICATIONS FOR MY COMPANY ──────────────────
exports.getCompanyApplications = catchAsync(async (req, res, next) => {
  // Find company profile for this user
  const company = await Company.findOne({ user: req.user.userId });
  if (!company) {
    return next(new AppError('Company profile not found.', 404));
  }

  const { status, page = 1, limit = 10 } = req.query;

  const filter = { company: company._id };
  if (status) filter.status = status;

  const pageNum  = Math.max(1, parseInt(page));
  const limitNum = Math.min(50, parseInt(limit));
  const skip     = (pageNum - 1) * limitNum;

  const [applications, total] = await Promise.all([
    Application.find(filter)
      .populate('candidate', 'name email skills')
      .populate('job', 'title jobType')
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum),
    Application.countDocuments(filter),
  ]);

  sendSuccess(res, { applications }, 200, {
    total,
    page:       pageNum,
    limit:      limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

// ─── GET SINGLE APPLICATION ────────────────────────────────
exports.getApplication = catchAsync(async (req, res, next) => {
  const application = await Application.findById(req.params.id)
    .populate('job',       'title jobType location salary')
    .populate('candidate', 'name email skills bio resumeUrl')
    .populate('company',   'name logoUrl');

  if (!application) {
    return next(new AppError('Application not found.', 404));
  }

  const isCandidate = application.candidate._id.toString() === req.user.userId;
  const isCompanyOwner = application.company.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isCandidate && !isCompanyOwner && !isAdmin) {
    return next(new AppError('You are not authorized to view this application.', 403));
  }

  sendSuccess(res, { application });
});

// ─── UPDATE APPLICATION STATUS (company only) ─────────────
exports.updateApplicationStatus = catchAsync(async (req, res, next) => {
  const application = await Application.findById(req.params.id)
    .select('+companyNotes');

  if (!application) {
    return next(new AppError('Application not found.', 404));
  }

  // Find the job to verify company ownership
  const job = await Job.findById(application.job);
  const isOwner = job.postedBy.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(
      new AppError('You can only update applications for your own job listings.', 403)
    );
  }

  application.status       = req.body.status;
  application.companyNotes = req.body.companyNotes || application.companyNotes;
  await application.save();  // triggers pre-save hook → sets statusUpdatedAt

  // Send status update email (non-blocking)
  try {
    const candidate = await User.findById(application.candidate).select('name email');
    const job       = await Job.findById(application.job).select('title');
    const company   = await Company.findById(application.company).select('name');
    await sendStatusUpdateEmail({
      candidateName:  candidate.name,
      candidateEmail: candidate.email,
      jobTitle:       job.title,
      companyName:    company.name,
      newStatus:        application.status,
    });
  } catch (emailError) {
    // Email failure should NOT fail the API response
    console.error('Email send failed:', emailError.message);
  }

  sendSuccess(res, { application });
});

// ─── WITHDRAW APPLICATION (candidate only) ────────────────
exports.withdrawApplication = catchAsync(async (req, res, next) => {
  const application = await Application.findById(req.params.id);

  if (!application) {
    return next(new AppError('Application not found.', 404));
  }

  const isOwner = application.candidate.toString() === req.user.userId;
  if (!isOwner) {
    return next(new AppError('You can only withdraw your own applications.', 403));
  }

  if (application.status === 'accepted') {
    return next(
      new AppError('You cannot withdraw an accepted application. Contact the company directly.', 400)
    );
  }

  await Application.findByIdAndDelete(req.params.id);

  // Decrement the job's application counter
  await Job.findByIdAndUpdate(application.job, {
    $inc: { totalApplications: -1 },
  });

  sendSuccess(res, null, 204);
});

exports.applyToJob = catchAsync(async(req, res, next) => {
  const { id: jobId } = req.params;
  const candidateId = req.user.userId;

  //1. check file was actually uploaded
  if(!req.file) {
    return next(new AppError('please upload your resume as a PDF', 400));
  }

  //2. check if job exists and is ActiveXObject
  const job = await Job.findById(jobId);
  if(!job){
    return next(new AppError('Job not found.', 404));
  }
  if(job.status !== 'active') {
    return next(new AppError('This job is no longer accepting applications', 400));
  }
  if(job.applicationDeadline < new Date()) {
    return next(new AppError('The application deadline for this job has passed', 400));
  }

  //3. check for duplicate applications
  const existingApplication = await Application.findOne({
    job: jobId,
    candidate: candidateId,
  });
  if(existingApplication) {
    return next(new AppError('you have already applied to this job', 409));
  }
  
  //4. get company for this job
  const company = await Company.findById(job.company);
  if(!company){
    return next(new AppError('Company not found.', 404));
  }

  //5. create application - resumeURL
  const application = await Application.create({
    job: jobId,
    candidate: candidateId,
    company: job.company,
    resumeUrl: req.file.path,
    coverLetter: req.body.coverLetter,
  });

  // 6. Increment job's application counter
  await Job.findByIdAndUpdate(jobId, {
    $inc: { totalApplications: 1},
  });

  sendSuccess(res, { application }, 201);
});