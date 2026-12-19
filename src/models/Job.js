const mongoose = require('mongoose');

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },

    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    title: {
      type: String,
      required: [true, 'Job title is required'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters'],
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },

    description: {
      type: String,
      required: [true, 'Job description is required'],
      minlength: [50, 'Description must be at least 50 characters'],
      maxlength: [5000, 'Description cannot exceed 5000 characters'],
    },

    requirements: {
      type: [String],
      required: [true, 'At least one requirement is required'],
      validate: {
        validator: (arr) => arr.length > 0,
        message: 'Please provide at least one requirement',
      },
    },

    skills: {
      type: [String],
      default: [],
    },

    jobType: {
      type: String,
      required: [true, 'Job type is required'],
      enum: {
        values: ['full-time', 'part-time', 'contract', 'internship', 'remote'],
        message: 'Job type must be full-time, part-time, contract, internship, or remote',
      },
    },

    experienceLevel: {
      type: String,
      required: [true, 'Experience level is required'],
      enum: {
        values: ['entry', 'mid', 'senior', 'lead', 'manager'],
        message: 'Please select a valid experience level',
      },
    },

    salary: {
      min: {
        type: Number,
        min: [0, 'Minimum salary cannot be negative'],
      },
      max: {
        type: Number,
        min: [0, 'Maximum salary cannot be negative'],
      },
      currency: {
        type: String,
        default: 'INR',
        enum: ['INR', 'USD', 'EUR', 'GBP'],
      },
      isVisible: {
        type: Boolean,
        default: true,
      },
    },

    location: {
      city:    { type: String, trim: true },
      state:   { type: String, trim: true },
      country: { type: String, trim: true, default: 'India' },
      isRemote: { type: Boolean, default: false },
    },

    applicationDeadline: {
      type: Date,
      required: [true, 'Application deadline is required'],
      validate: {
        validator: function (date) {
          return date > new Date();
        },
        message: 'Application deadline must be in the future',
      },
    },

    status: {
      type: String,
      enum: ['active', 'paused', 'closed', 'draft'],
      default: 'active',
    },

    isModerated: {
      type: Boolean,
      default: false,
    },

    moderationReason: {
      type: String,
      maxlength: 500,
      trim: true,
    },

    totalApplications: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─── Indexes ───────────────────────────────────────────────
jobSchema.index({ status: 1, createdAt: -1 });
jobSchema.index({ status: 1, applicationDeadline: 1 });
jobSchema.index({ company: 1, createdAt: -1 });
jobSchema.index({ postedBy: 1, createdAt: -1 });
jobSchema.index({ jobType: 1 });
jobSchema.index({ experienceLevel: 1 });
jobSchema.index({ 'location.city': 1 });
jobSchema.index({ 'salary.min': 1, 'salary.max': 1 });
jobSchema.index({ title: 'text', description: 'text', skills: 'text' });

// ─── Virtual: is job expired ───────────────────────────────
jobSchema.virtual('isExpired').get(function () {
  return this.applicationDeadline < new Date();
});

// ─── Virtual: days remaining ───────────────────────────────
jobSchema.virtual('daysRemaining').get(function () {
  const diff = this.applicationDeadline - new Date();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
});

/** What anyone may see: no moderation details, and no salary the employer chose to hide. */
jobSchema.methods.toPublic = function () {
  const job = this.toJSON();
  delete job.isModerated;
  delete job.moderationReason;
  if (job.salary?.isVisible === false) delete job.salary;
  return job;
};

const Job = mongoose.model('Job', jobSchema);

module.exports = Job;
