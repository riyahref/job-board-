const Application = require('../models/Application');
const Company = require('../models/Company');
const Interview = require('../models/Interview');
const Job = require('../models/Job');
const { createNotification } = require('../utils/notify');
const { sendRecruiterEmail } = require('../utils/email');
const { purgeResume, releaseResumeFile } = require('./aiAnalysis');

/** Cancel what is still to come. The version makes a change by the recruiter at the same moment fail. */
async function cancelInterviews(application, cancellationReason) {
  const { modifiedCount } = await Interview.updateMany(
    { application, status: { $in: ['scheduled', 'rescheduled'] } },
    { $set: { status: 'cancelled', cancellationReason }, $inc: { __v: 1 } }
  );
  return modifiedCount;
}
exports.cancelInterviews = cancelInterviews;

/** Delete an application with its file, AI results and upcoming interviews. Needs `resumePublicId`. */
exports.withdraw = async (application) => {
  const resume = { userId: application.candidate, resumeId: application._id };
  await purgeResume(resume);
  const removed = await Application.findByIdAndDelete(application._id);
  await purgeResume(resume); // Again, for work that finished in between.
  await releaseResumeFile(application.resumePublicId);
  if (!removed) return; // Another request was first and does the rest.

  const job = await Job.findByIdAndUpdate(application.job, { $inc: { totalApplications: -1 } });
  const cancelled = await cancelInterviews(application._id, 'The candidate withdrew the application.');
  const company = await Company.findById(application.company).select('user').populate('user', 'name email isActive');
  if (company?.user) {
    await createNotification({
      user: company.user._id,
      type: 'recruiter_activity',
      title: 'Application Withdrawn',
      message: `A candidate withdrew from ${job?.title || 'one of your jobs'}.${cancelled ? ' The interview was cancelled.' : ''}`,
      metadata: { jobId: application.job },
    });
    if (cancelled && company.user.isActive) {
      sendRecruiterEmail({
        event: 'withdrawal', key: application._id, name: company.user.name, email: company.user.email, jobTitle: job?.title || 'your job',
      });
    }
  }
};
