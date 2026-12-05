import { ApiError } from '../middleware/errorHandler.js';
import { Notification } from '../models/index.js';
import { isNotificationForUser, ROLES } from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';

export const listNotifications = asyncHandler(async (req, res) => {
  const activeDivision = req.query.division || 'ALL';
  const rows = await Notification.find().sort({ createdAt: -1 });
  const visible = rows
    .map((n) => n.toJSON())
    .filter((n) => isNotificationForUser(n, req.user, activeDivision));
  return res.json({ data: visible });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const ntf = await Notification.findById(req.params.id);
  if (!ntf) throw new ApiError(404, 'Notification not found.');
  if (!isNotificationForUser(ntf.toJSON(), req.user, 'ALL')) {
    throw new ApiError(403, 'Access denied to this notification.');
  }

  ntf.isRead = true;
  if (!ntf.readByUserIds.includes(req.user.id)) {
    ntf.readByUserIds.push(req.user.id);
  }
  await ntf.save();
  return res.json({ data: ntf.toJSON(), message: 'Notification marked read.' });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const activeDivision = req.body?.division || 'ALL';
  const rows = await Notification.find({ isRead: false });

  await Promise.all(
    rows
      .filter((doc) => isNotificationForUser(doc.toJSON(), req.user, activeDivision))
      .map((doc) => {
        doc.isRead = true;
        if (!doc.readByUserIds.includes(req.user.id)) {
          doc.readByUserIds.push(req.user.id);
        }
        return doc.save();
      })
  );

  return res.json({ data: { marked: true }, message: 'All notifications marked read.' });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const ntf = await Notification.findById(req.params.id);
  if (!ntf) {
    return res.json({ data: { id: req.params.id }, message: 'Notification removed.' });
  }
  if (!isNotificationForUser(ntf.toJSON(), req.user, 'ALL')) {
    throw new ApiError(403, 'Access denied: cannot dismiss another user notification.');
  }

  if (req.user.role === ROLES.FOUNDER) {
    await Notification.deleteOne({ _id: req.params.id });
  } else {
    if (!ntf.dismissedByUserIds.includes(req.user.id)) {
      ntf.dismissedByUserIds.push(req.user.id);
    }
    await ntf.save();
  }

  return res.json({ data: { id: req.params.id }, message: 'Notification dismissed.' });
});
