const Application = require('../models/Application');
const Company = require('../models/Company');
const Interview = require('../models/Interview');
const Job = require('../models/Job');
const { createNotification } = require('../utils/notify');
const { purgeResume, releaseResumeFile } = require('./aiAnalysis');

/** Delete an application with its file, AI results and upcoming interviews. Needs `resumePublicId`. */
exports.withdraw = async (application) => {
  const resume = { userId: application.candidate, resumeId: application._id };
  await purgeResume(resume);
  const removed = await Application.findByIdAndDelete(application._id);
  await purgeResume(resume); // Again, for work that finished in between.
  await releaseResumeFile(application.resumePublicId);
  if (!removed) return; // Another request was first and does the rest.

  const job = await Job.findByIdAndUpdate(application.job, { $inc: { totalApplications: -1 } });
  const { modifiedCount } = await Interview.updateMany(
    { application: application._id, status: { $in: ['scheduled', 'rescheduled'] } },
    { status: 'cancelled', cancellationReason: 'The candidate withdrew the application.' }
  );
  const company = await Company.findById(application.company).select('user');
  if (company) {
    await createNotification({
      user: company.user,
      type: 'recruiter_activity',
      title: 'Application Withdrawn',
      message: `A candidate withdrew from ${job?.title || 'one of your jobs'}.${modifiedCount ? ' The interview was cancelled.' : ''}`,
      metadata: { jobId: application.job },
    });
  }
};
