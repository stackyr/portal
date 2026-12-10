import { ApiError } from '../middleware/errorHandler.js';
import { LeaveRequest } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { hasPermission, PERMISSIONS } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

export const listLeaves = asyncHandler(async (req, res) => {
  const canApprove = hasPermission(req.user, PERMISSIONS.LEAVE_APPROVE);
  const filter = canApprove ? {} : { userId: req.user.id };
  const rows = await LeaveRequest.find(filter).sort({ createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const submitLeaveRequest = asyncHandler(async (req, res) => {
  const division = req.user.division === 'ALL' ? 'WEB' : req.user.division;
  const leave = await LeaveRequest.create({
    _id: uid('lv'),
    userId: req.user.id,
    employeeName: req.user.name,
    division,
    leaveType: req.body.leaveType || 'CASUAL',
    fromDate: req.body.fromDate,
    toDate: req.body.toDate,
    reason: req.body.reason,
    status: 'PENDING',
    reviewerComment: '',
  });

  await pushNotification({
    recipientRoles: ['HR', 'ADMIN', 'FOUNDER'],
    recipientUserIds: [req.user.id],
    division,
    category: 'APPROVAL',
    type: 'LEAVE_REQUESTED',
    title: 'Leave Request Awaiting Approval',
    message: `${req.user.name} applied for ${leave.leaveType} leave (${leave.fromDate} to ${leave.toDate}).`,
    link: '/approvals',
  });

  return res.status(201).json({ data: leave.toJSON(), message: 'Leave request submitted.' });
});

export const reviewLeave = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { decision, comment = '' } = req.body;
  const leave = await LeaveRequest.findById(id);
  if (!leave) throw new ApiError(404, 'Leave request not found.');

  const isApprover = hasPermission(req.user, PERMISSIONS.LEAVE_APPROVE);
  const isSelfCancel = leave.userId === req.user.id && decision === 'CANCELLED';

  if (!isApprover && !isSelfCancel) {
    throw new ApiError(403, 'Only HR, Admin, or Founder can approve or reject leave requests.');
  }

  leave.status = decision;
  leave.reviewerComment = comment;
  leave.reviewedBy = req.user.id;
  await leave.save();

  await pushNotification({
    recipientRoles: ['HR', 'FOUNDER', 'ADMIN'],
    recipientUserIds: [leave.userId],
    division: leave.division || 'ALL',
    category: decision === 'APPROVED' ? 'COMPLETE' : 'STATUS',
    type: `LEAVE_${decision}`,
    title: `Leave ${decision}`,
    message: `${leave.employeeName}'s leave request was ${decision.toLowerCase()} by ${req.user.name}${
      comment ? `: ${comment}` : '.'
    }`,
    link: '/leaves',
  });

  await appendAudit({
    actor: req.user,
    action: `LEAVE_${decision}`,
    resourceType: 'LeaveRequest',
    resourceId: id,
    metadata: `${decision} leave for ${leave.employeeName}`,
    req,
  });

  return res.json({ data: leave.toJSON(), message: `Leave marked ${decision}.` });
});

export const deleteLeaveRequest = asyncHandler(async (req, res) => {
  const leave = await LeaveRequest.findById(req.params.id);
  if (!leave) throw new ApiError(404, 'Leave request not found.');

  const isOwnerPending = leave.userId === req.user.id && leave.status === 'PENDING';
  const canApprove = hasPermission(req.user, PERMISSIONS.LEAVE_APPROVE);
  if (!isOwnerPending && !canApprove) {
    throw new ApiError(403, 'Permission denied to delete this leave request.');
  }

  await LeaveRequest.deleteOne({ _id: leave.id });
  await appendAudit({
    actor: req.user,
    action: 'LEAVE_DELETED',
    resourceType: 'LeaveRequest',
    resourceId: leave.id,
    metadata: `Deleted leave request for ${leave.employeeName} (${leave.fromDate} - ${leave.toDate})`,
    req,
  });

  return res.json({ data: { id: leave.id, deleted: true }, message: 'Leave request deleted.' });
});
