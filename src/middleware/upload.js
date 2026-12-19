const crypto = require('crypto');
const multer = require('multer');
const cloudinary = require('../config/cloudinary');
const AppError = require('../utils/AppError');
const logger = require('../utils/logger');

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

/**
 * Upload validated PDF buffer to Cloudinary with authenticated (private) access.
 */
const uploadResumeToPrivateStorage = (buffer) => {
  const publicId = `job-board-resumes/${crypto.randomUUID()}`;
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        public_id: publicId,
        resource_type: 'raw',
        type: 'authenticated',
        overwrite: false,
        timeout: 30000,
      },
      (error, result) => {
        if (error) {
          logger.error(`Resume upload failed: ${error.http_code || ''} ${error.message || 'no answer'}`);
          return reject(new AppError('The file could not be stored. Please try again shortly.', 503));
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );
    stream.end(buffer);
  });
};

const deleteResumeFromStorage = async (publicId) => {
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: 'raw',
      type: 'authenticated',
    });
  } catch (err) {
    // The record is already gone, so the request still succeeds. The id allows a manual clean-up.
    logger.error(`Stored resume not deleted: ${publicId} ${err?.http_code || ''}`);
  }
};

/** `cloudinary.url()` ignores `expires_at`. Cloudinary refuses this link once that time has passed. */
const getSignedResumeUrl = (publicId, expiresInSeconds = 300) =>
  cloudinary.utils.private_download_url(publicId, '', {
    resource_type: 'raw',
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + expiresInSeconds,
  });

upload.validatePdfMagicBytes = validatePdfMagicBytes;
upload.uploadResumeToPrivateStorage = uploadResumeToPrivateStorage;
upload.deleteResumeFromStorage = deleteResumeFromStorage;
upload.getSignedResumeUrl = getSignedResumeUrl;

module.exports = upload;
