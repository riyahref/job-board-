const Interview = require('../models/Interview');
const Application = require('../models/Application');
const Company = require('../models/Company');
const User = require('../models/User');
const Job = require('../models/Job');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { findPage } = require('../utils/paging');
const { createNotification } = require('../utils/notify');
const { recordAudit } = require('../utils/audit');
const { sendInterviewEmail } = require('../utils/email');

const UPCOMING = ['scheduled', 'rescheduled'];
const CLOSED = ['accepted', 'rejected', 'withdrawn'];

async function emailCandidate(event, interview) {
  const [candidate, company, job] = await Promise.all([
    User.findById(interview.candidate).select('name email'),
    Company.findById(interview.company).select('name'),
    Job.findById(interview.job).select('title'),
  ]);
  if (!candidate || !company || !job) return;
  sendInterviewEmail({
    event, interview, candidateName: candidate.name, candidateEmail: candidate.email, jobTitle: job.title, companyName: company.name,
  });
}

exports.listInterviews = catchAsync(async (req, res) => {
  const filter = {};
  if (req.user.role === 'candidate') {
    filter.candidate = req.user.userId;
  } else if (req.user.role === 'company') {
    const company = await Company.findOne({ user: req.user.userId, isDeleted: { $ne: true } });
    if (!company) {
      return sendSuccess(res, { interviews: [] });
    }
    filter.company = company._id;
  }

  const { items, meta } = await findPage(
    Interview, filter, req.query,
    (q) => {
      q.populate('job', 'title').populate('company', 'name').populate('candidate', 'name email');
      // Notes are the recruiter's own.
      return req.user.role === 'candidate' ? q.select('-notes -participants') : q;
    },
    '-scheduledAt'
  );
  sendSuccess(res, { interviews: items }, 200, meta);
});

exports.scheduleInterview = catchAsync(async (req, res, next) => {
  const { applicationId, scheduledAt, timezone, type, locationOrLink, participants, notes } = req.body;

  const application = await Application.findById(applicationId);
  if (!application) {
    return next(new AppError('Application not found.', 404));
  }
  const job = await Job.findById(application.job);
  if (!job) {
    return next(new AppError('Associated job not found.', 404));
  }
  if (job.postedBy.toString() !== req.user.userId && req.user.role !== 'admin') {
    return next(new AppError('You are not authorized to schedule interviews for this application.', 403));
  }
  if (CLOSED.includes(application.status)) {
    return next(new AppError(`This application is already ${application.status}.`, 400));
  }

  const interview = await Interview.create({
    application: application._id,
    job: application.job,
    company: application.company,
    candidate: application.candidate,
    scheduledBy: req.user.userId,
    scheduledAt,
    timezone,
    type,
    locationOrLink,
    participants,
    notes,
  });

  // Only while the application is still open: it may have been rejected or withdrawn in the meantime.
  const scheduled = application.status === 'interview_scheduled'
    ? {}
    : {
        $set: { status: 'interview_scheduled', statusUpdatedAt: new Date() },
        $push: { statusHistory: { status: 'interview_scheduled', changedBy: req.user.userId, note: 'Interview scheduled' } },
      };
  if (!(await Application.findOneAndUpdate({ _id: application._id, status: { $nin: CLOSED } }, scheduled))) {
    await Interview.deleteOne({ _id: interview._id });
    return next(new AppError('This application was withdrawn or decided meanwhile.', 409));
  }

  await createNotification({
    user: application.candidate,
    type: 'interview_scheduled',
    title: 'Interview Scheduled',
    message: `An interview has been scheduled for ${job.title}.`,
    metadata: { interviewId: interview._id, applicationId: application._id },
  });

  await recordAudit({
    actor: req.user.userId,
    action: 'interview_scheduled',
    targetType: 'interview',
    targetId: interview._id,
    metadata: { applicationId: application._id },
  });

  await emailCandidate('scheduled', interview);

  sendSuccess(res, { interview }, 201);
});

const findUpcoming = async (req, action) => {
  const interview = await Interview.findById(req.params.id);
  if (!interview) throw new AppError('Interview not found.', 404);

  const company = await Company.findById(interview.company);
  if (company?.user.toString() !== req.user.userId && req.user.role !== 'admin') {
    throw new AppError(`You are not authorized to ${action} this interview.`, 403);
  }
  if (!UPCOMING.includes(interview.status)) {
    throw new AppError(`This interview is already ${interview.status}.`, 400);
  }
  return interview;
};

exports.updateInterview = catchAsync(async (req, res, next) => {
  const interview = await findUpcoming(req, 'update');
  const { scheduledAt, status, ...details } = req.body;

  if (status === 'completed' && interview.scheduledAt > new Date()) {
    return next(new AppError('This interview has not taken place yet.', 400));
  }
  interview.set(details);
  if (status) interview.status = status;
  if (scheduledAt) interview.set({ scheduledAt, status: 'rescheduled' });

  // What the candidate needs to know: not the recruiter's own notes.
  const candidateSees = ['scheduledAt', 'timezone', 'type', 'locationOrLink'].some((f) => interview.isModified(f));
  await interview.save();

  if (candidateSees) {
    await createNotification({
      user: interview.candidate,
      type: 'interview_rescheduled',
      title: 'Interview Updated',
      message: 'Your scheduled interview details have been updated.',
      metadata: { interviewId: interview._id },
    });
    await emailCandidate('updated', interview);
  }

  sendSuccess(res, { interview });
});

exports.cancelInterview = catchAsync(async (req, res) => {
  const interview = await findUpcoming(req, 'cancel');

  interview.status = 'cancelled';
  interview.cancellationReason = req.body.reason || 'Cancelled by recruiter';
  await interview.save();

  await createNotification({
    user: interview.candidate,
    type: 'interview_cancelled',
    title: 'Interview Cancelled',
    message: 'Your scheduled interview has been cancelled.',
    metadata: { interviewId: interview._id },
  });
  await emailCandidate('cancelled', interview);

  sendSuccess(res, { interview });
});
