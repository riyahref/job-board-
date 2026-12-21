const User = require('../models/User');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const upload = require('../middleware/upload');
const { recordAudit } = require('../utils/audit');
const { purgeResume, releaseResumeFile } = require('../services/aiAnalysis');
const { enqueueResume, inBackground } = require('../services/aiJobs');

/** Search only finds analyzed resumes, so keep a discoverable candidate's default one analyzed. */
const keepDiscoverable = (user) => {
  const resume = user.talentDiscovery?.isDiscoverable && user.resumes?.find((r) => r.isDefault);
  if (resume) {
    inBackground('resume analysis', () => enqueueResume({ userId: user._id, resumeId: resume._id }));
  }
};

exports.getProfile = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('-resumes.publicId');
  if (!user) {
    return next(new AppError('User not found.', 404));
  }
  sendSuccess(res, { profile: user });
});

exports.updateProfile = catchAsync(async (req, res, next) => {
  const user = await User.findByIdAndUpdate(
    req.user.userId,
    req.body, // Only the fields in updateProfileSchema get this far.
    { returnDocument: 'after', runValidators: true }
  ).select('-resumes.publicId');

  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  sendSuccess(res, { profile: user });
});

exports.listResumes = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('resumes');
  if (!user) {
    return next(new AppError('User not found.', 404));
  }
  sendSuccess(res, { resumes: user.resumes || [] });
});

exports.uploadResume = catchAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('Please upload your resume as a PDF.', 400));
  }
  if (!upload.validatePdfMagicBytes(req.file.buffer)) {
    return next(new AppError('Invalid PDF file content.', 400));
  }

  const user = await User.findById(req.user.userId);
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  if ((user.resumes || []).length >= 10) {
    return next(new AppError('Maximum of 10 saved resumes reached. Please delete an older resume first.', 400));
  }

  const uploaded = await upload.uploadResumeToPrivateStorage(req.file.buffer);
  const setAsDefault = user.resumes.length === 0 || req.body.isDefault === 'true' || req.body.isDefault === true;

  if (setAsDefault) {
    user.resumes.forEach((r) => { r.isDefault = false; });
  }

  user.resumes.push({
    filename: req.file.originalname || 'resume.pdf',
    url: uploaded.url,
    publicId: uploaded.publicId,
    size: req.file.size,
    isDefault: setAsDefault,
    uploadedAt: new Date(),
  });
  user.resumeUrl = uploaded.url;

  try {
    await user.save();
  } catch (err) {
    await upload.deleteResumeFromStorage(uploaded.publicId);
    throw err;
  }

  if (setAsDefault) keepDiscoverable(user);

  const created = user.resumes[user.resumes.length - 1];
  sendSuccess(res, {
    resume: {
      _id: created._id,
      filename: created.filename,
      size: created.size,
      isDefault: created.isDefault,
      uploadedAt: created.uploadedAt,
    },
  }, 201);
});

exports.setDefaultResume = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId);
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  const target = user.resumes.id(req.params.resumeId);
  if (!target) {
    return next(new AppError('Resume not found.', 404));
  }

  user.resumes.forEach((r) => {
    r.isDefault = r._id.toString() === req.params.resumeId;
  });
  user.resumeUrl = target.url;
  await user.save();
  keepDiscoverable(user);

  sendSuccess(res, { resumes: user.resumes });
});

exports.deleteResume = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('+resumes.publicId');
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  const target = user.resumes.id(req.params.resumeId);
  if (!target) {
    return next(new AppError('Resume not found.', 404));
  }

  // First, so that a failure here leaves the resume in place and the request can be retried.
  await purgeResume({ userId: req.user.userId, resumeId: req.params.resumeId });

  const publicId = target.publicId;
  target.deleteOne();

  if (user.resumes.length > 0 && !user.resumes.some((r) => r.isDefault)) {
    user.resumes[0].isDefault = true;
    user.resumeUrl = user.resumes[0].url;
  } else if (user.resumes.length === 0) {
    user.resumeUrl = undefined;
  }

  await user.save();
  // Again, for work that finished in between.
  await purgeResume({ userId: req.user.userId, resumeId: req.params.resumeId });
  keepDiscoverable(user);
  await releaseResumeFile(publicId);

  sendSuccess(res, null, 204);
});

exports.getResumeDownloadUrl = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.user.userId).select('+resumes.publicId');
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  const target = user.resumes.id(req.params.resumeId);
  if (!target) {
    return next(new AppError('Resume not found.', 404));
  }

  if (!target.publicId) {
    return next(new AppError('No file is stored for this resume. Please upload it again.', 404));
  }

  sendSuccess(res, { resumeUrl: upload.getSignedResumeUrl(target.publicId) });
});

// Consent to be found by verified companies. Off unless the candidate turns it on.
exports.setDiscoverability = catchAsync(async (req, res, next) => {
  const { isDiscoverable } = req.body;
  if (typeof isDiscoverable !== 'boolean') {
    return next(new AppError('isDiscoverable must be true or false.', 400));
  }

  const user = await User.findByIdAndUpdate(
    req.user.userId,
    { talentDiscovery: { isDiscoverable, consentedAt: isDiscoverable ? new Date() : null } },
    { returnDocument: 'after' }
  );
  if (!user) {
    return next(new AppError('User not found.', 404));
  }

  await recordAudit({
    actor: req.user.userId,
    action: isDiscoverable ? 'talent_discovery_enabled' : 'talent_discovery_disabled',
    targetType: 'user',
    targetId: req.user.userId,
  });
  keepDiscoverable(user);

  sendSuccess(res, { talentDiscovery: user.talentDiscovery });
});
