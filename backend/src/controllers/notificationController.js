import { Notification } from '../models/index.js';
import { isNotificationForUser } from '../utils/permissions.js';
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
  if (ntf) {
    ntf.isRead = true;
    if (!ntf.readByUserIds.includes(req.user.id)) {
      ntf.readByUserIds.push(req.user.id);
    }
    await ntf.save();
  }
  return res.json({ data: ntf ? ntf.toJSON() : null, message: 'Notification marked read.' });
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
  await Notification.deleteOne({ _id: req.params.id });
  return res.json({ data: { id: req.params.id }, message: 'Notification deleted.' });
});
