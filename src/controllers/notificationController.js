const Notification = require('../models/Notification');
const catchAsync = require('../utils/catchAsync');
const AppError = require('../utils/AppError');
const { sendSuccess } = require('../utils/response');
const { findPage } = require('../utils/paging');

exports.listNotifications = catchAsync(async (req, res) => {
  const filter = { user: req.user.userId };
  const [{ items, meta }, unreadCount] = await Promise.all([
    findPage(Notification, filter, req.query),
    Notification.countDocuments({ ...filter, isRead: false }),
  ]);
  sendSuccess(res, { notifications: items, unreadCount }, 200, meta);
});

exports.markAsRead = catchAsync(async (req, res, next) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user.userId },
    { isRead: true, readAt: new Date() },
    { returnDocument: 'after' }
  );

  if (!notification) {
    return next(new AppError('Notification not found.', 404));
  }

  sendSuccess(res, { notification });
});

exports.markAllAsRead = catchAsync(async (req, res) => {
  await Notification.updateMany(
    { user: req.user.userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  sendSuccess(res, { message: 'All notifications marked as read.' });
});
