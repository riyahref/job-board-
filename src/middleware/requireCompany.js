const Company = require('../models/Company');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');

/** A recruiter acts for a company. Once it is deleted, so is their access to its jobs and applicants. */
module.exports = catchAsync(async (req, res, next) => {
  if (req.user.role !== 'company') return next();
  const company = await Company.findOne({ user: req.user.userId, isDeleted: { $ne: true } });
  if (!company) return next(new AppError('Create a company profile first.', 403));
  req.company = company;
  next();
});
