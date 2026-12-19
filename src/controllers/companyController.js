const Company     = require('../models/Company');
const Job         = require('../models/Job');
const catchAsync  = require('../utils/catchAsync');
const AppError    = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { invalidateCache } = require('../middleware/cache');
const { recordAudit } = require('../utils/audit');
const { createNotification } = require('../utils/notify');
const { findPage } = require('../utils/paging');

// Why a company was rejected is between it and the administrator.
const PUBLIC_FIELDS = '-verificationStatus -verificationReason -verifiedAt -isDeleted -deletedAt';
const UNVERIFIED = { isVerified: false, verificationStatus: 'pending', verificationReason: null, verifiedAt: null };

// ─── CREATE company profile ────────────────────────────────
exports.createCompany = catchAsync(async (req, res, next) => {
  // Check if this user already has a company profile
  const existingCompany = await Company.findOne({ user: req.user.userId });
  if (existingCompany && !existingCompany.isDeleted) {
    return next(new AppError('You already have a company profile.', 409));
  }

  const { name, description, industry, size, website, location } = req.body;
  const profile = { name, description, industry, size, website, location };

  // One profile per account, so a new one replaces the deleted one and has to be verified again.
  const company = existingCompany
    ? await existingCompany.set({ ...profile, ...UNVERIFIED, isDeleted: false, deletedAt: null }).save()
    : await Company.create({ ...profile, user: req.user.userId });

  sendSuccess(res, { company }, 201);
});

// ─── GET all companies (public) ────────────────────────────
exports.getAllCompanies = catchAsync(async (req, res) => {
  const { items, meta } = await findPage(Company, { isDeleted: { $ne: true } }, req.query, (q) =>
    q.select(PUBLIC_FIELDS).populate('user', 'name')
  );
  sendSuccess(res, { count: items.length, companies: items }, 200, meta);
});

// ─── GET single company (public) ──────────────────────────
exports.getCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findOne({ _id: req.params.id, isDeleted: { $ne: true } })
    .select(PUBLIC_FIELDS)
    .populate('user', 'name');

  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  sendSuccess(res, { company });
});

// ─── GET my company profile ────────────────────────────────
exports.getMyCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findOne({ user: req.user.userId, isDeleted: { $ne: true } });

  if (!company) {
    return next(new AppError('You have not created a company profile yet.', 404));
  }

  sendSuccess(res, { company });
});

// ─── VERIFY company (admin only) ───────────────────────────
exports.verifyCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findOneAndUpdate(
    { _id: req.params.id, isDeleted: { $ne: true } },
    {
      isVerified: true,
      verificationStatus: 'approved',
      verificationReason: req.body?.reason || 'Verified by administrator',
      verifiedAt: new Date(),
    },
    { returnDocument: 'after', runValidators: true }
  );

  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  await recordAudit({
    actor: req.user.userId,
    action: 'company_verified',
    targetType: 'company',
    targetId: company._id,
  });

  await createNotification({
    user: company.user,
    type: 'company_verification',
    title: 'Company Verified',
    message: `${company.name} has been verified by HireLens administration.`,
    metadata: { companyId: company._id },
  });

  sendSuccess(res, { company });
});

// ─── UPDATE company ────────────────────────────────────────
exports.updateCompany = catchAsync(async (req, res, next) => {
  let company = await Company.findById(req.params.id);

  if (!company || company.isDeleted) {
    return next(new AppError('Company not found.', 404));
  }

  // Check ownership — company user can only edit their own
  const isOwner = company.user.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(new AppError('You are not authorized to update this company.', 403));
  }

  // The administrator verified that this is the named company. A rejected one may correct itself and ask again.
  const renamed = req.body.name !== undefined && req.body.name !== company.name;
  const recheck = !isAdmin && ((company.isVerified && renamed) || company.verificationStatus === 'rejected');

  company = await Company.findByIdAndUpdate(
    req.params.id,
    { ...req.body, ...(recheck ? UNVERIFIED : {}) },
    {
      returnDocument: 'after',           // return updated document
      runValidators: true, // run schema validators on update
    }
  );

  sendSuccess(res, { company });
});

// ─── DELETE company (idempotent soft-delete + cascade close jobs) ───
exports.deleteCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findById(req.params.id);

  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  // Only admin or owner can delete
  const isOwner = company.user.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(new AppError('You are not authorized to delete this company.', 403));
  }

  if (!company.isDeleted) {
    company.isDeleted = true;
    company.deletedAt = new Date();
    await company.save();

    await Job.updateMany(
      { company: company._id, status: { $ne: 'closed' } },
      { $set: { status: 'closed' } }
    );
    await invalidateCache(['cache:/api/v1/jobs*']);
    await recordAudit({
      actor: req.user.userId, action: 'company_deleted', targetType: 'company', targetId: company._id,
    });
  }

  sendSuccess(res, null, 204);
});
