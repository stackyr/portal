import { ApiError } from '../middleware/errorHandler.js';
import { Attendance } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { hasPermission, PERMISSIONS } from '../utils/permissions.js';
import { asyncHandler, todayISO, uid } from '../utils/uid.js';

export const listAttendance = asyncHandler(async (req, res) => {
  const canManage = hasPermission(req.user, PERMISSIONS.ATTENDANCE_MANAGE);
  const filter = canManage ? {} : { userId: req.user.id };
  if (canManage && req.query.userId) {
    filter.userId = req.query.userId;
  }
  const rows = await Attendance.find(filter).sort({ date: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const checkInOut = asyncHandler(async (req, res) => {
  const today = todayISO();
  const nowTime = new Date().toTimeString().slice(0, 5);
  const existing = await Attendance.findOne({ userId: req.user.id, date: today });

  if (!existing) {
    const rec = await Attendance.create({
      _id: uid('att'),
      userId: req.user.id,
      date: today,
      checkIn: nowTime,
      checkOut: null,
      status: 'PRESENT',
      hours: 0,
    });

    await pushNotification({
      recipientRoles: ['HR', 'ADMIN'],
      recipientUserIds: [req.user.id],
      division: req.user.division || 'ALL',
      category: 'STATUS',
      type: 'ATTENDANCE_CHECK_IN',
      title: 'Shift Check-In Logged',
      message: `${req.user.name} checked in at ${nowTime}.`,
      link: '/attendance',
    });

    return res.status(201).json({
      data: { action: 'CHECK_IN', record: rec.toJSON() },
      message: `Checked in at ${nowTime}.`,
    });
  }

  if (!existing.checkOut) {
    const [h1, m1] = existing.checkIn.split(':').map(Number);
    const [h2, m2] = nowTime.split(':').map(Number);
    const diff = Math.max(0.1, Number(((h2 * 60 + m2 - (h1 * 60 + m1)) / 60).toFixed(1)));
    existing.checkOut = nowTime;
    existing.hours = diff;
    await existing.save();

    await pushNotification({
      recipientRoles: ['HR', 'ADMIN'],
      recipientUserIds: [req.user.id],
      division: req.user.division || 'ALL',
      category: 'COMPLETE',
      type: 'ATTENDANCE_CHECK_OUT',
      title: 'Shift Completed',
      message: `${req.user.name} checked out at ${nowTime} (${diff} hrs logged).`,
      link: '/attendance',
    });

    return res.json({
      data: { action: 'CHECK_OUT', record: existing.toJSON() },
      message: `Checked out at ${nowTime}.`,
    });
  }

  throw new ApiError(409, 'You have already completed check-in and check-out for today.');
});

export const deleteAttendance = asyncHandler(async (req, res) => {
  const rec = await Attendance.findById(req.params.id);
  if (!rec) throw new ApiError(404, 'Attendance record not found.');

  await Attendance.deleteOne({ _id: rec.id });
  await appendAudit({
    actor: req.user,
    action: 'ATTENDANCE_DELETED',
    resourceType: 'Attendance',
    resourceId: rec.id,
    metadata: `Deleted attendance log (${rec.date}) for ${rec.userId}`,
    req,
  });

  return res.json({ data: { id: rec.id, deleted: true }, message: 'Attendance record deleted.' });
});
