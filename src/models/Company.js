const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,  // one user = one company profile
    },

    name: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      minlength: [2, 'Company name must be at least 2 characters'],
      maxlength: [100, 'Company name cannot exceed 100 characters'],
    },

    description: {
      type: String,
      required: [true, 'Company description is required'],
      minlength: [20, 'Description must be at least 20 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },

    industry: {
      type: String,
      required: [true, 'Industry is required'],
      enum: {
        values: [
          'Technology',
          'Finance',
          'Healthcare',
          'Education',
          'Retail',
          'Manufacturing',
          'Consulting',
          'Media',
          'Other',
        ],
        message: 'Please select a valid industry',
      },
    },

    size: {
      type: String,
      enum: {
        values: ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'],
        message: 'Please select a valid company size',
      },
    },

    website: {
      type: String,
      // The validators check the address fully.
      match: [/^https?:\/\//, 'Please provide a valid URL (must start with http:// or https://)'],
    },

    location: {
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      country: {
        type: String,
        trim: true,
        default: 'India',
      },
    },

    logoUrl: {
      type: String,
      default: null,
    },

    isVerified: {
      type: Boolean,
      default: false,
      // only admin can set this to true
    },

    verificationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },

    verificationReason: {
      type: String,
      maxlength: 500,
      trim: true,
    },

    verifiedAt: {
      type: Date,
    },

    // Invented for the public demo. Set by scripts/seed-demo.js only.
    isDemo: {
      type: Boolean,
      default: false,
    },

    isDeleted: {
      type: Boolean,
      default: false,
    },

    deletedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// ─── Indexes ───────────────────────────────────────────────

companySchema.index({ industry: 1 });
companySchema.index({ isVerified: 1 });
companySchema.index({ createdAt: -1 });
companySchema.index({ name: 'text' });  // enables text search

// ─── Virtual: full location string ────────────────────────
companySchema.virtual('fullLocation').get(function () {
  const { city, state, country } = this.location || {};
  return [city, state, country].filter(Boolean).join(', ');
});

const Company = mongoose.model('Company', companySchema);

module.exports = Company;
