const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema(
  {
    application: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Application',
      required: true,
    },
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
    },
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    scheduledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    timezone: {
      type: String,
      default: 'UTC',
      trim: true,
    },
    type: {
      type: String,
      enum: ['video', 'phone', 'onsite'],
      default: 'video',
    },
    locationOrLink: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    participants: [
      {
        type: String,
        trim: true,
      },
    ],
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['scheduled', 'rescheduled', 'cancelled', 'completed'],
      default: 'scheduled',
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  // Two changes at once: the second is refused instead of undoing the first, such as a cancellation.
  { timestamps: true, optimisticConcurrency: true }
);

interviewSchema.index({ application: 1 });
interviewSchema.index({ candidate: 1, scheduledAt: 1 });
interviewSchema.index({ company: 1, scheduledAt: 1 });

module.exports = mongoose.model('Interview', interviewSchema);
