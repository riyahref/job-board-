const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const hide = require('./hide');

const resumeSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true, trim: true },
    url: { type: String, required: true },
    publicId: { type: String, select: false },
    size: { type: Number },
    isDefault: { type: Boolean, default: false },
    uploadedAt: { type: Date, default: Date.now },
  },
  // The stored address does not expire. Browsers get a short-lived link from the download endpoints.
  { toJSON: { transform: hide(['url', 'publicId']) } }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [50, 'Name cannot exceed 50 characters'],
    },

    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      // The validators check the format fully. This must stay simple: nested repeats can hang the server.
      match: [/^[^\s@]+@[^\s@]+$/, 'Please provide a valid email'],
    },

    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false,
    },

    role: {
      type: String,
      enum: {
        values: ['admin', 'company', 'candidate'],
        message: 'Role must be admin, company, or candidate',
      },
      default: 'candidate',
    },

    skills: {
      type: [String],
      default: undefined,
    },

    bio: {
      type: String,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
    },

    resumeUrl: {
      type: String,
    },

    headline: {
      type: String,
      maxlength: [120, 'Headline cannot exceed 120 characters'],
      trim: true,
    },

    phone: {
      type: String,
      maxlength: [30, 'Phone cannot exceed 30 characters'],
      trim: true,
    },

    location: {
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      country: { type: String, trim: true },
    },

    links: {
      portfolio: { type: String, trim: true },
      linkedin: { type: String, trim: true },
      github: { type: String, trim: true },
    },

    education: [
      {
        institution: { type: String, trim: true, required: true },
        degree: { type: String, trim: true, required: true },
        field: { type: String, trim: true },
        startYear: { type: Number },
        endYear: { type: Number },
      },
    ],

    experience: [
      {
        company: { type: String, trim: true, required: true },
        title: { type: String, trim: true, required: true },
        startDate: { type: Date },
        endDate: { type: Date },
        isCurrent: { type: Boolean, default: false },
        description: { type: String, maxlength: 1000, trim: true },
      },
    ],

    resumes: [resumeSchema],

    // Opt-in: verified companies may find this candidate by skill.
    talentDiscovery: {
      isDiscoverable: { type: Boolean, default: false },
      consentedAt: { type: Date, default: null },
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    // Shared account of the public demo. Set by scripts/seed-demo.js only.
    isDemo: {
      type: Boolean,
      default: false,
    },

    passwordChangedAt: {
      type: Date,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },

    // Only hashes of emailed tokens are stored.
    emailVerificationToken: {
      type: String,
      select: false,
    },

    emailVerificationExpires: {
      type: Date,
      select: false,
    },

    passwordResetToken: {
      type: String,
      select: false,
    },

    passwordResetExpires: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: hide([
        'password', 'resumeUrl', 'passwordResetToken', 'passwordResetExpires',
        'emailVerificationToken', 'emailVerificationExpires',
      ]),
    },
  }
);

// ─── Indexes ───────────────────────────────────────────────

userSchema.index({ role: 1 });
userSchema.index({ createdAt: -1 });
userSchema.index({ passwordResetToken: 1 }, { sparse: true });
userSchema.index({ emailVerificationToken: 1 }, { sparse: true });
userSchema.index({ 'resumes.publicId': 1 }, { sparse: true });
userSchema.index(
  { 'talentDiscovery.isDiscoverable': 1 },
  { partialFilterExpression: { 'talentDiscovery.isDiscoverable': true } }
);

// ─── Pre-Save Hook: Hash Password ─────────────────────────
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  if (!this.isNew) this.passwordChangedAt = new Date(); // Ends every existing session.
  this.password = await bcrypt.hash(this.password, 12);
});

// ─── Instance Method: Compare Passwords ───────────────────
userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

// ─── Instance Method: Check if Password Changed After JWT ─
userSchema.methods.passwordChangedAfter = function (jwtTimestamp) {
  if (this.passwordChangedAt) {
    const changedTime = parseInt(
      this.passwordChangedAt.getTime() / 1000,
      10
    );
    return jwtTimestamp < changedTime;
  }
  return false;
};

// ─── Virtual: Profile Completeness ────────────────────────
userSchema.virtual('isProfileComplete').get(function () {
  if (this.role === 'candidate') {
    return !!(this.bio && this.skills?.length > 0 && this.resumeUrl);
  }
  return true;
});

const User = mongoose.model('User', userSchema);

module.exports = User;
