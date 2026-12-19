const User = require('../models/User');
const Company = require('../models/Company');
const Job = require('../models/Job');
const Application = require('../models/Application');
const AuditEvent = require('../models/AuditEvent');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { recordAudit } = require('../utils/audit');
const { createNotification } = require('../utils/notify');
const { invalidateCache } = require('../middleware/cache');
const { findPage } = require('../utils/paging');
const { escapeRegex } = require('../utils/rules');

exports.getOverview = catchAsync(async (req, res) => {
  const [
    totalUsers,
    candidateCount,
    recruiterCount,
    companyCount,
    activeJobs,
    pendingVerifications,
    totalApplications,
  ] = await Promise.all([
    User.countDocuments({}),
    User.countDocuments({ role: 'candidate' }),
    User.countDocuments({ role: 'company' }),
    Company.countDocuments({ isDeleted: { $ne: true } }),
    Job.countDocuments({ status: 'active' }),
    Company.countDocuments({ isDeleted: { $ne: true }, isVerified: false, verificationStatus: 'pending' }),
    Application.countDocuments({}),
  ]);

  sendSuccess(res, {
    overview: {
      totalUsers,
      candidateCount,
      recruiterCount,
      companyCount,
      activeJobs,
      pendingVerifications,
      totalApplications,
    },
  });
});

const contains = (text) => new RegExp(escapeRegex(text), 'i');

exports.listUsers = catchAsync(async (req, res) => {
  const { role, isActive, search } = req.query;
  const filter = {
    ...(role ? { role } : {}),
    ...(isActive ? { isActive: isActive === 'true' } : {}),
    ...(search ? { $or: [{ name: contains(search) }, { email: contains(search) }] } : {}),
  };
  const { items, meta } = await findPage(User, filter, req.query, (q) =>
    q.select('name email role isActive isEmailVerified createdAt')
  );
  sendSuccess(res, { users: items }, 200, meta);
});

exports.updateUserStatus = catchAsync(async (req, res, next) => {
  const { isActive } = req.body;
  // Also keeps the last administrator from disappearing.
  if (!isActive && req.params.id === req.user.userId) {
    return next(new AppError('You cannot deactivate your own account.', 400));
  }

  const user = await User.findByIdAndUpdate(
    req.params.id,
    { isActive },
    { returnDocument: 'after' }
  ).select('name email role isActive');

  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  await recordAudit({
    actor: req.user.userId,
    action: isActive ? 'user_activated' : 'user_deactivated',
    targetType: 'user',
    targetId: user._id,
  });

  sendSuccess(res, { user });
});

exports.listCompaniesForAdmin = catchAsync(async (req, res) => {
  const { verificationStatus, search } = req.query;
  const filter = {
    isDeleted: { $ne: true },
    ...(verificationStatus ? { verificationStatus } : {}),
    ...(search ? { name: contains(search) } : {}),
  };
  const { items, meta } = await findPage(Company, filter, req.query, (q) =>
    q.populate('user', 'name email isEmailVerified')
  );
  sendSuccess(res, { companies: items }, 200, meta);
});

exports.rejectCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findOneAndUpdate(
    { _id: req.params.id, isDeleted: { $ne: true } },
    {
      isVerified: false,
      verificationStatus: 'rejected',
      verificationReason: req.body.reason || 'Verification rejected by administrator.',
      verifiedAt: new Date(),
    },
    { returnDocument: 'after' }
  );

  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  await recordAudit({
    actor: req.user.userId,
    action: 'company_verification_rejected',
    targetType: 'company',
    targetId: company._id,
    metadata: { reason: company.verificationReason },
  });

  await createNotification({
    user: company.user,
    type: 'company_verification',
    title: 'Company Verification Rejected',
    message: `Your company verification was rejected: ${company.verificationReason}`,
    metadata: { companyId: company._id },
  });

  sendSuccess(res, { company });
});

exports.listJobsForAdmin = catchAsync(async (req, res) => {
  const { status, search } = req.query;
  const filter = { ...(status ? { status } : {}), ...(search ? { title: contains(search) } : {}) };
  const { items, meta } = await findPage(Job, filter, req.query, (q) => q.populate('company', 'name isVerified'));
  sendSuccess(res, { jobs: items }, 200, meta);
});

exports.moderateJob = catchAsync(async (req, res, next) => {
  const { status, reason } = req.body;
  if (status === 'active') {
    const current = await Job.findById(req.params.id).select('applicationDeadline');
    if (current && current.applicationDeadline <= new Date()) {
      return next(new AppError('The application deadline of this job has passed.', 400));
    }
  }

  const job = await Job.findByIdAndUpdate(
    req.params.id,
    {
      status,
      // While set, only an administrator can reactivate the job.
      isModerated: status !== 'active',
      moderationReason: status === 'active' ? null : reason || 'Moderated by administrator',
    },
    { returnDocument: 'after' }
  );

  if (!job) {
    return next(new AppError('Job not found.', 404));
  }

  await invalidateCache(['cache:/api/v1/jobs*']);

  await recordAudit({
    actor: req.user.userId,
    action: `job_moderated_${status}`,
    targetType: 'job',
    targetId: job._id,
    metadata: { reason: reason || null },
  });

  await createNotification({
    user: job.postedBy,
    type: 'recruiter_activity',
    title: status === 'active' ? 'Job Reactivated' : 'Job Taken Offline',
    message:
      status === 'active'
        ? `An administrator reactivated ${job.title}.`
        : `An administrator set ${job.title} to ${status}. Reason: ${job.moderationReason}`.slice(0, 500),
    metadata: { jobId: job._id },
  });

  sendSuccess(res, { job });
});

exports.listAuditEvents = catchAsync(async (req, res) => {
  const { items, meta } = await findPage(AuditEvent, {}, req.query, (q) => q.populate('actor', 'name role'));
  sendSuccess(res, { events: items }, 200, meta);
});
