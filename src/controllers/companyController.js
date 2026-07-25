const Company     = require('../models/Company');
const catchAsync  = require('../utils/catchAsync');
const AppError    = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');

// ─── CREATE company profile ────────────────────────────────
exports.createCompany = catchAsync(async (req, res, next) => {
  // Check if this user already has a company profile
  const existingCompany = await Company.findOne({ user: req.user.userId });
  if (existingCompany) {
    return next(new AppError('You already have a company profile.', 409));
  }

  const company = await Company.create({
    ...req.body,
    user: req.user.userId,  // attach logged-in user's ID
  });

  sendSuccess(res, { company }, 201);
});

// ─── GET all companies (public) ────────────────────────────
exports.getAllCompanies = catchAsync(async (req, res, next) => {
  const companies = await Company.find({ })
    .populate('user', 'name email')  // attach user's name+email
    .sort('-createdAt');

  sendSuccess(res, {
    count: companies.length,
    companies,
  });
});

// ─── GET single company (public) ──────────────────────────
exports.getCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findById(req.params.id)
    .populate('user', 'name email');

  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  sendSuccess(res, { company });
});

// ─── GET my company profile ────────────────────────────────
exports.getMyCompany = catchAsync(async (req, res, next) => {
  const company = await Company.findOne({ user: req.user.userId });

  if (!company) {
    return next(new AppError('You have not created a company profile yet.', 404));
  }

  sendSuccess(res, { company });
});

// ─── UPDATE company ────────────────────────────────────────
exports.updateCompany = catchAsync(async (req, res, next) => {
  let company = await Company.findById(req.params.id);

  if (!company) {
    return next(new AppError('Company not found.', 404));
  }

  // Check ownership — company user can only edit their own
  const isOwner = company.user.toString() === req.user.userId;
  const isAdmin = req.user.role === 'admin';

  if (!isOwner && !isAdmin) {
    return next(new AppError('You are not authorized to update this company.', 403));
  }

  // Admin-only field: isVerified
  if (req.body.isVerified !== undefined && !isAdmin) {
    return next(new AppError('Only admins can verify companies.', 403));
  }

  company = await Company.findByIdAndUpdate(
    req.params.id,
    req.body,
    {
      new: true,           // return updated document
      runValidators: true, // run schema validators on update
    }
  );

  sendSuccess(res, { company });
});

// ─── DELETE company ────────────────────────────────────────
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

  await Company.findByIdAndDelete(req.params.id);

  sendSuccess(res, null, 204);
});