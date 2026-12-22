/**
 * How one resume would come through an applicant tracking system for a pasted job description.
 *
 * Nothing is stored: neither the file, nor the job text, nor the result. Asking for advice sends the same input again.
 */
const mongoose = require('mongoose');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { recordAudit } = require('../utils/audit');
const upload = require('../middleware/upload');
const { downloadResume } = require('../services/aiAnalysis');
const { forRequest, analyzeAtsViaAI, adviseAtsViaAI } = require('../services/aiClient');

const MIN_JOB_TEXT = 40;
const MAX_JOB_TEXT = 15000;
const MAX_TITLE = 200;

/** What is wrong with a file, in words that help. Anything else the AI service reports stays internal. */
const FILE_PROBLEMS = {
  NO_EXTRACTABLE_TEXT: 'No text could be read from this PDF. It is probably a scan or a picture, and most hiring systems cannot read it either. Export it from your editor as a PDF with text.',
  ENCRYPTED_PDF: 'This PDF is protected with a password. Save a copy without one.',
  CORRUPTED_PDF: 'This PDF could not be opened. Export it again from your editor.',
  FILE_TOO_LARGE: 'This file is too large.',
};

const text = (value) => (typeof value === 'string' ? value.trim() : '');

async function readFile(req) {
  if (req.file) {
    if (!upload.validatePdfMagicBytes(req.file.buffer)) {
      throw new AppError('Invalid file format. Only real PDF documents are accepted.', 400);
    }
    return req.file.buffer;
  }
  const resumeId = text(req.body?.resumeId);
  if (!mongoose.isValidObjectId(resumeId)) throw new AppError('Choose a saved resume or upload a PDF.', 400);
  try {
    return await downloadResume({ userId: req.user.userId, resumeId });
  } catch (err) {
    if (err.code === 'RESUME_NOT_FOUND') throw new AppError('Resume not found.', 404);
    if (err.isOperational) throw err;
    throw new AppError('Your saved resume could not be opened right now. Try again, or upload the file here.', 503);
  }
}

async function readInput(req) {
  const jobDescription = text(req.body?.jobDescription);
  const jobTitle = text(req.body?.jobTitle);
  if (jobDescription.length < MIN_JOB_TEXT) throw new AppError('Paste the job description. A few lines are needed at least.', 400);
  if (jobDescription.length > MAX_JOB_TEXT) throw new AppError(`The job description can have up to ${MAX_JOB_TEXT} characters.`, 400);
  if (jobTitle.length > MAX_TITLE) throw new AppError(`The job title can have up to ${MAX_TITLE} characters.`, 400);
  const file = await readFile(req);
  return {
    filename: 'resume.pdf', // The name of the file often holds the person's name, and nothing needs it.
    content_base64: file.toString('base64'),
    job_title: jobTitle,
    job_description: jobDescription,
  };
}

const ask = (call) =>
  forRequest(() =>
    call().catch((err) => {
      const problem = err.upstreamStatus === 422 && FILE_PROBLEMS[err.code];
      throw problem ? new AppError(problem, 422) : err;
    })
  );

exports.checkResume = catchAsync(async (req, res) => {
  const input = await readInput(req);
  const { report } = await ask(() => analyzeAtsViaAI(input));
  sendSuccess(res, { report });
});

/** Sends lines of the resume, without name and contact details, to a language model. Only when the person agreed. */
exports.adviseResume = catchAsync(async (req, res) => {
  if (![true, 'true'].includes(req.body?.consent)) {
    throw new AppError('Agree to the use of the language model first.', 400);
  }
  const input = await readInput(req);
  await recordAudit({
    actor: req.user.userId, action: 'language_model_consent', targetType: 'user', targetId: req.user.userId,
    metadata: { purpose: 'ats_advice' },
  });
  const { advice } = await ask(() => adviseAtsViaAI({ ...input, external_processing_consent: true }));
  sendSuccess(res, { advice });
});
