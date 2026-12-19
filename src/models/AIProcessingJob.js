const mongoose = require('mongoose');

const aiProcessingJobSchema = new mongoose.Schema(
  {
    jobType: {
      type: String,
      enum: ['RESUME_PARSE', 'JOB_ANALYZE', 'MATCH_EVALUATE'],
      required: true,
    },
    entityId: { type: String, required: true },
    requestedBy: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }], default: [] },
    status: {
      type: String,
      enum: ['PENDING', 'QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED', 'RETRYING', 'CANCELLED'],
      default: 'PENDING',
    },
    attemptCount: { type: Number, default: 0 },
    idempotencyKey: { type: String, required: true, unique: true },
    errorCode: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
  },
  { timestamps: true }
);

aiProcessingJobSchema.index({ status: 1, createdAt: -1 });
// Of no use once the work is long done. MongoDB removes old records itself.
aiProcessingJobSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 });

module.exports = mongoose.model('AIProcessingJob', aiProcessingJobSchema);
