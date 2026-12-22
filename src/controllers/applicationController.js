const Application = require('../models/Application');
const Job = require('../models/Job');
const Company = require('../models/Company');
const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { findPage } = require('../utils/paging');
const { sendApplicationConfirmation, sendStatusUpdateEmail, sendRecruiterEmail } = require('../utils/email');
const { createNotification } = require('../utils/notify');
const { recordAudit } = require('../utils/audit');
const upload = require('../middleware/upload');
const { withdraw, cancelInterviews } = require('../services/applications');
const { enqueueResume, inBackground } = require('../services/aiJobs');
const { DEMO_REFUSAL } = require('../services/demo');

const isAdmin = (req) => req.user.role === 'admin';

/** The application with its job as anyone may see it. For everyone but the employer and administrators. */
const withPublicJob = (application) =>
  application.job?.toPublic ? { ...application.toJSON(), job: application.job.toPublic() } : application;

// ─── GET MY APPLICATIONS (candidate) ──────────────────────
exports.getMyApplications = catchAsync(async (req, res) => {
  const { items, meta } = await findPage(Application, { candidate: req.user.userId }, req.query, (q) =>
    q.select('+resumePublicId').populate('job', 'title jobType location salary status').populate('company', 'name logoUrl')
  );
  sendSuccess(res, { count: items.length, applications: items.map(withPublicJob) }, 200, meta);
});

// ─── GET APPLICATIONS FOR A JOB (company) ─────────────────
exports.getJobApplications = catchAsync(async (req, res, next) => {
  const job = await Job.findById(req.params.jobId);
  if (!job) {
    return next(new AppError('Job not found.', 404));
  }
  if (job.postedBy.toString() !== req.user.userId && !isAdmin(req)) {
    return next(new AppError('You can only view applications for your own jobs.', 403));
  }

  const { items, meta } = await findPage(Application, { job: job._id }, req.query, (q) =>
    q.select('+resumePublicId').populate('candidate', 'name email skills bio')
  );
  sendSuccess(res, { count: items.length, applications: items }, 200, meta);
});

// ─── GET ALL APPLICATIONS FOR MY COMPANY ──────────────────
exports.getCompanyApplications = catchAsync(async (req, res, next) => {
  const company = req.company || (await Company.findOne({ user: req.user.userId, isDeleted: { $ne: true } }));
  if (!company) {
    return next(new AppError('Company profile not found.', 404));
  }

  const { status, jobId } = req.query;
  const filter = { company: company._id, ...(status ? { status } : {}), ...(jobId ? { job: jobId } : {}) };
  const { items, meta } = await findPage(Application, filter, req.query, (q) =>
    q.select('+resumePublicId').populate('candidate', 'name email skills').populate('job', 'title jobType')
  );
  sendSuccess(res, { applications: items }, 200, meta);
});

const isEmployer = (req, application) => application.company?.user?.toString() === req.user.userId;

/** The candidate, the company that received the application, or an administrator. */
const mayRead = (req, application) =>
  isAdmin(req) ||
  (application.candidate?._id || application.candidate)?.toString() === req.user.userId ||
  isEmployer(req, application);

// ─── GET SINGLE APPLICATION ────────────────────────────────
exports.getApplication = catchAsync(async (req, res, next) => {
  const query = Application.findById(req.params.id, '+resumePublicId')
    .populate('job', 'title jobType location salary')
    .populate('candidate', 'name email phone headline location links skills bio education experience')
    .populate('company', 'name logoUrl user');

  if (req.user.role === 'company' || isAdmin(req)) {
    query.select('+notes +companyNotes');
  }

  const application = await query;
  if (!application) {
    return next(new AppError('Application not found.', 404));
  }
  if (!mayRead(req, application)) {
    return next(new AppError('You are not authorized to view this application.', 403));
  }

  const seesWholeJob = isAdmin(req) || isEmployer(req, application);
  sendSuccess(res, { application: seesWholeJob ? application : withPublicJob(application) });
});

// ─── GET APPLICATION RESUME (short-lived link) ────────────
exports.getApplicationResume = catchAsync(async (req, res, next) => {
  const application = await Application.findById(req.params.id).select('+resumePublicId').populate('company', 'user');

  if (!application) {
    return next(new AppError('Application not found.', 404));
  }
  if (!mayRead(req, application)) {
    return next(new AppError('You are not authorized to access this resume.', 403));
  }

  // Never fall back to the stored address: it does not expire.
  if (!application.resumePublicId) {
    return next(new AppError('No resume file is attached to this application.', 404));
  }

  sendSuccess(res, { resumeUrl: upload.getSignedResumeUrl(application.resumePublicId) });
});

/** An application to one of the recruiter's own jobs, with that job. */
async function findForRecruiter(req, fields, refusal) {
  const application = await Application.findById(req.params.id).select(fields);
  if (!application) throw new AppError('Application not found.', 404);

  const job = await Job.findById(application.job);
  if (!job) throw new AppError('Associated job not found.', 404);
  if (job.postedBy.toString() !== req.user.userId && !isAdmin(req)) throw new AppError(refusal, 403);
  return { application, job };
}

// ─── ADD RECRUITER NOTE (company/admin only) ───────────────
exports.addRecruiterNote = catchAsync(async (req, res) => {
  const { application } = await findForRecruiter(
    req, '+notes', 'You are not authorized to add notes to this application.'
  );
  application.notes.push({ author: req.user.userId, text: req.body.text });
  await application.save();

  sendSuccess(res, { notes: application.notes }, 201);
});

// ─── UPDATE APPLICATION STATUS (company only) ─────────────
const NEXT_STATUS = {
  pending: ['reviewed', 'shortlisted', 'interview_scheduled', 'accepted', 'rejected'],
  reviewed: ['shortlisted', 'interview_scheduled', 'accepted', 'rejected'],
  shortlisted: ['interview_scheduled', 'accepted', 'rejected'],
  interview_scheduled: ['accepted', 'rejected'],
  accepted: [],
  rejected: [],
  withdrawn: [],
};

exports.updateApplicationStatus = catchAsync(async (req, res, next) => {
  const { application, job } = await findForRecruiter(
    req, '+companyNotes', 'You can only update applications for your own job listings.'
  );
  const { status, companyNotes, note } = req.body;
  const previous = application.status;

  if (status === previous) {
    // Saved twice, or only the notes changed: nothing new for the candidate.
    if (companyNotes) {
      application.companyNotes = companyNotes;
      await application.save();
    }
    return sendSuccess(res, { application });
  }
  if (!(NEXT_STATUS[previous] || []).includes(status)) {
    return next(new AppError(`Invalid status transition from ${previous} to ${status}.`, 400));
  }

  // Only if nobody else changed it since it was read.
  const updated = await Application.findOneAndUpdate(
    { _id: application._id, status: previous },
    {
      $set: { status, statusUpdatedAt: new Date(), ...(companyNotes ? { companyNotes } : {}) },
      $push: { statusHistory: { status, changedBy: req.user.userId, note: note || undefined } },
    },
    { returnDocument: 'after', runValidators: true }
  ).select('+companyNotes');
  if (!updated) {
    return next(new AppError('This application was changed meanwhile. Please reload it.', 409));
  }

  if (status === 'rejected') await cancelInterviews(updated._id, 'The application was not selected.');

  await createNotification({
    user: updated.candidate,
    type: 'application_status_changed',
    title: 'Application Status Updated',
    message: `Your application status for ${job.title} is now ${status.replace(/_/g, ' ')}.`,
    metadata: { applicationId: updated._id, jobId: job._id, status },
  });

  await recordAudit({
    actor: req.user.userId,
    action: `application_status_${status}`,
    targetType: 'application',
    targetId: updated._id,
  });

  const [candidate, company] = await Promise.all([
    User.findById(updated.candidate).select('name email'),
    Company.findById(updated.company).select('name'),
  ]);
  if (candidate && company) {
    sendStatusUpdateEmail({
      candidateName: candidate.name, candidateEmail: candidate.email, jobTitle: job.title, companyName: company.name,
      newStatus: status,
    });
  }

  sendSuccess(res, { application: updated });
});

// ─── WITHDRAW APPLICATION (candidate only) ────────────────
exports.withdrawApplication = catchAsync(async (req, res, next) => {
  const application = await Application.findById(req.params.id).select('+resumePublicId');

  if (!application) {
    return next(new AppError('Application not found.', 404));
  }
  if (application.candidate.toString() !== req.user.userId) {
    return next(new AppError('You can only withdraw your own applications.', 403));
  }
  if (application.status === 'accepted') {
    return next(
      new AppError('You cannot withdraw an accepted application. Contact the company directly.', 400)
    );
  }

  await withdraw(application);
  sendSuccess(res, null, 204);
});

// ─── APPLY TO A JOB (candidate) ───────────────────────────
exports.applyToJob = catchAsync(async (req, res, next) => {
  const jobId = req.params.id;
  const candidateId = req.user.userId;
  const { resumeId, coverLetter } = req.body;

  if (req.user.isDemo && (req.file || coverLetter)) {
    return next(new AppError(`${DEMO_REFUSAL} You can apply with the saved resume and no cover letter.`, 403));
  }
  if (!req.file && !resumeId) {
    return next(new AppError('please upload your resume as a PDF or select a saved resume', 400));
  }
  if (req.file && !upload.validatePdfMagicBytes(req.file.buffer)) {
    return next(new AppError('Invalid PDF file content.', 400));
  }

  const job = await Job.findById(jobId);
  if (!job || job.status === 'draft') {
    return next(new AppError('Job not found.', 404));
  }
  if (job.status !== 'active') {
    return next(new AppError('This job is no longer accepting applications', 400));
  }
  if (job.applicationDeadline < new Date()) {
    return next(new AppError('The application deadline for this job has passed', 400));
  }

  const alreadyApplied = new AppError('you have already applied to this job', 409);
  if (await Application.findOne({ job: jobId, candidate: candidateId })) {
    return next(alreadyApplied);
  }

  const company = await Company.findById(job.company);
  if (!company || company.isDeleted) {
    return next(new AppError('Company not found.', 404));
  }

  // Anyone can open the demo recruiter's account, so a real resume must never arrive there.
  if (company.isDemo && !req.user.isDemo) {
    return next(new AppError('This is a sample job from the demo, so you cannot apply for it.', 403));
  }
  if (req.user.isDemo && !company.isDemo) {
    return next(new AppError('This is a real job. The demo account can only apply for the sample jobs.', 403));
  }

  const candidate = await User.findById(candidateId).select('+resumes.publicId');
  let stored;
  if (req.file) {
    stored = await upload.uploadResumeToPrivateStorage(req.file.buffer);
  } else {
    stored = candidate?.resumes?.id(resumeId);
    if (!stored?.publicId) {
      return next(new AppError('Selected resume not found.', 404));
    }
  }

  let application;
  try {
    application = await Application.create({
      job: jobId,
      candidate: candidateId,
      company: job.company,
      resumeUrl: stored.url,
      resumePublicId: stored.publicId,
      coverLetter,
      statusHistory: [{ status: 'pending', changedBy: candidateId, note: 'Application submitted' }],
    });
  } catch (err) {
    if (req.file) await upload.deleteResumeFromStorage(stored.publicId);
    throw err.code === 11000 ? alreadyApplied : err; // Submitted twice at the same moment.
  }
  await Job.findByIdAndUpdate(jobId, { $inc: { totalApplications: 1 } });
  if (!(await User.exists({ _id: candidateId }))) {
    // The account was deleted meanwhile, so nothing of it may stay behind.
    await withdraw(application);
    return next(new AppError('The user belonging to this token no longer exists.', 401));
  }

  // Lets the employer search and evaluate the submitted resume. Applying never waits for it.
  inBackground('application analysis', () =>
    enqueueResume({ userId: candidateId, resumeId: application._id, source: 'application' })
  );

  await createNotification({
    user: candidateId,
    type: 'application_submitted',
    title: 'Application Submitted',
    message: `Your application for ${job.title} at ${company.name} has been submitted.`,
    metadata: { applicationId: application._id, jobId: job._id },
    dedupeKey: `app_submitted:${application._id}`,
  });
  await createNotification({
    user: company.user,
    type: 'recruiter_activity',
    title: 'New Application Received',
    message: `A new candidate applied for ${job.title}.`,
    metadata: { applicationId: application._id, jobId: job._id },
    dedupeKey: `app_received:${application._id}`,
  });
  sendApplicationConfirmation({
    candidateName: candidate.name, candidateEmail: candidate.email, jobTitle: job.title, companyName: company.name,
  });

  const recruiter = await User.findOne({ _id: company.user, isActive: true }).select('name email');
  if (recruiter) {
    sendRecruiterEmail({ event: 'application', name: recruiter.name, email: recruiter.email, jobTitle: job.title });
  }

  sendSuccess(res, { application }, 201);
});
