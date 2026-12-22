const crypto = require('crypto');
const multer = require('multer');
const cloudinary = require('../config/cloudinary');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const FileDeletion = require('../models/FileDeletion');

const ALLOWED_MIME_TYPES = ['application/pdf'];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const fileFilter = (req, file, cb) => {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError('Only PDF files are allowed for resumes.', 400), false);
  }
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
});

/**
 * Validate PDF magic bytes (%PDF-) to prevent MIME-type spoofing.
 */
const validatePdfMagicBytes = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 5) {
    return false;
  }
  return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
};

/** Storage that was never configured is not a temporary fault: say so, and keep it out of the retries. */
const STORAGE_OFF_MESSAGE = 'Resume storage is not available on this server yet.';
const requireStorage = () => {
  if (cloudinary.isStorageConfigured()) return;
  logger.warn('Resume storage is off: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are not all set.');
  throw Object.assign(new AppError(STORAGE_OFF_MESSAGE, 503), { code: 'STORAGE_NOT_CONFIGURED' });
};

const QUICK_MS = 10000;
/** No answer, or a fault at Cloudinary (the SDK reports a timeout as 499): asking again may help. */
const isTemporary = (err) => !err?.http_code || err.http_code === 429 || err.http_code >= 499;

/** Repeat a call once after a temporary failure, unless the person has been waiting for long already. */
async function withRetry(call) {
  const started = Date.now();
  try {
    return await call();
  } catch (err) {
    if (!isTemporary(err) || Date.now() - started > QUICK_MS) throw err;
    await new Promise((resolve) => setTimeout(resolve, 500));
    return call();
  }
}

const uploadOnce = (publicId, buffer) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      // Without overwriting, a repeat finds the file of an attempt whose answer was lost.
      { public_id: publicId, resource_type: 'raw', type: 'authenticated', overwrite: false, timeout: 30000 },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(buffer);
  });

/** Store a validated PDF so that it can only be read through a signed link. */
const uploadResumeToPrivateStorage = async (buffer, name = crypto.randomUUID()) => {
  requireStorage();
  const publicId = `job-board-resumes/${name}`;
  try {
    const result = await withRetry(() => uploadOnce(publicId, buffer));
    return { url: result.secure_url, publicId: result.public_id };
  } catch (err) {
    logger.error(`Resume upload failed: ${err?.http_code || ''} ${err?.message || 'no answer'}`);
    // It may have arrived although the answer did not, and nothing would refer to it.
    if (isTemporary(err)) await FileDeletion.add(publicId);
    throw new AppError('The file could not be stored. Please try again shortly.', 503);
  }
};

/** Throws when the file may still be there. `invalidate` also clears copies in Cloudinary's delivery network. */
const destroyStoredFile = async (publicId) => {
  // Throwing keeps the deletion queued: the file may exist in the account that is configured later.
  requireStorage();
  const { result } = await withRetry(() =>
    cloudinary.uploader.destroy(publicId, { resource_type: 'raw', type: 'authenticated', invalidate: true, timeout: 30000 })
  );
  if (result !== 'ok' && result !== 'not found') throw new Error(`Unexpected answer: ${result}`);
};

/** The record is already gone, so the request succeeds either way. A failed deletion is repeated every hour. */
const deleteResumeFromStorage = async (publicId) => {
  if (!publicId) return;
  try {
    await destroyStoredFile(publicId);
  } catch (err) {
    logger.error(`Stored resume not deleted yet: ${err?.http_code || err?.message || 'no answer'}`);
    await FileDeletion.add(publicId);
  }
};

/** `cloudinary.url()` ignores `expires_at`. Cloudinary refuses this link once that time has passed. */
const getSignedResumeUrl = (publicId, expiresInSeconds = 300) => {
  requireStorage();
  return cloudinary.utils.private_download_url(publicId, '', {
    resource_type: 'raw',
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  });
};

upload.validatePdfMagicBytes = validatePdfMagicBytes;
upload.uploadResumeToPrivateStorage = uploadResumeToPrivateStorage;
upload.destroyStoredFile = destroyStoredFile;
upload.deleteResumeFromStorage = deleteResumeFromStorage;
upload.getSignedResumeUrl = getSignedResumeUrl;

module.exports = upload;
