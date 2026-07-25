const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema(
  {
    job: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Job',
      required: true,
    },

    candidate: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },

    // Resume at time of application
    resumeUrl: {
      type: String,
      required: [true, 'Resume URL is required'],
    },

    coverLetter: {
      type: String,
      maxlength: [1000, 'Cover letter cannot exceed 1000 characters'],
    },

    status: {
      type: String,
      enum: {
        values: ['pending', 'reviewed', 'accepted', 'rejected'],
        message: 'Invalid status value',
      },
      default: 'pending',
    },

    // Company's internal notes (hidden from candidate)
    companyNotes: {
      type: String,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      select: false,   // candidates never see this
    },

    // When company changed the status
    statusUpdatedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─── Compound Unique Index ──────────────────────────────────
// One candidate can only apply to one job once
applicationSchema.index(
  { job: 1, candidate: 1 },
  { unique: true }
);

// ─── Other Indexes ─────────────────────────────────────────
applicationSchema.index({ candidate: 1 });
applicationSchema.index({ company: 1 });
applicationSchema.index({ status: 1 });

// ─── Pre-save: track when status changes ──────────────────
applicationSchema.pre('save', async function () {
  if (this.isModified('status')) {
    this.statusUpdatedAt = new Date();
  }
});

const Application = mongoose.model('Application', applicationSchema);

module.exports = Application;