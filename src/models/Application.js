const mongoose = require('mongoose');
const hide = require('./hide');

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

    resumePublicId: {
      type: String,
      select: false,
    },

    coverLetter: {
      type: String,
      maxlength: [1000, 'Cover letter cannot exceed 1000 characters'],
    },

    status: {
      type: String,
      enum: {
        values: [
          'pending',
          'reviewed',
          'shortlisted',
          'interview_scheduled',
          'accepted',
          'rejected',
          'withdrawn',
        ],
        message: 'Invalid status value',
      },
      default: 'pending',
    },

    statusHistory: [
      {
        status: { type: String, required: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: String, maxlength: 500, trim: true },
        changedAt: { type: Date, default: Date.now },
      },
    ],

    // Company's internal notes (hidden from candidate)
    companyNotes: {
      type: String,
      maxlength: [500, 'Notes cannot exceed 500 characters'],
      select: false,   // candidates never see this
    },

    notes: {
      type: [
        {
          author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          text: { type: String, required: true, maxlength: 1000, trim: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      select: false,
    },

    // When company changed the status
    statusUpdatedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    // The stored address does not expire. GET /applications/:id/resume returns a short-lived link.
    toJSON: { virtuals: true, transform: hide(['resumeUrl', 'resumePublicId']) },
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
applicationSchema.index({ candidate: 1, createdAt: -1 });
applicationSchema.index({ company: 1, createdAt: -1 });
applicationSchema.index({ company: 1, status: 1, createdAt: -1 });
applicationSchema.index({ job: 1, createdAt: -1 });
applicationSchema.index({ resumePublicId: 1 }, { sparse: true });

// ─── Pre-save: track when status changes ──────────────────
applicationSchema.pre('save', async function () {
  if (this.isModified('status')) {
    this.statusUpdatedAt = new Date();
  }
});

const Application = mongoose.model('Application', applicationSchema);

module.exports = Application;
