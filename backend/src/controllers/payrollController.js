import { ApiError } from '../middleware/errorHandler.js';
import { Payroll, User } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { calculateNetPayable } from '../utils/calculations.js';
import { hasPermission, PERMISSIONS, ROLES } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

export const listPayrolls = asyncHandler(async (req, res) => {
  const role = req.user.role;
  let filter = {};
  if (role === ROLES.STAFF || role === ROLES.ADMIN) {
    filter = { staffId: req.user.id };
  } else if (role === ROLES.PAYOUT) {
    filter = {
      status: { $in: ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'PAID', 'ON_HOLD'] },
    };
  }
  const rows = await Payroll.find(filter).sort({ year: -1, createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const createPayrollDraft = asyncHandler(async (req, res) => {
  const payload = req.body;
  const emp = await User.findById(payload.staffId);
  if (!emp) throw new ApiError(404, 'Employee not found.');

  const duplicate = await Payroll.findOne({
    staffId: emp.id,
    month: payload.month,
    year: Number(payload.year),
    status: { $ne: 'CANCELLED' },
  });
  if (duplicate) {
    throw new ApiError(
      409,
      `Payroll record already exists for ${emp.name} for ${payload.month} ${payload.year}.`
    );
  }

  const totals = calculateNetPayable(payload);
  const status = payload.submitForReview ? 'FOUNDER_REVIEW' : 'HR_DRAFT';
  const division = emp.division === 'ALL' ? 'WEB' : emp.division;

  const rec = await Payroll.create({
    _id: uid('pay'),
    staffId: emp.id,
    employeeName: emp.name,
    division,
    month: payload.month,
    year: Number(payload.year),
    baseAmount: Number(payload.baseAmount),
    bonuses: Number(payload.bonuses) || 0,
    appMarginBonus: Number(payload.appMarginBonus) || 0,
    allowances: Number(payload.allowances) || 0,
    deductions: Number(payload.deductions) || 0,
    netPayable: totals.netPayable,
    status,
    transactionId: '',
    paidBy: null,
    paidAt: null,
    founderComment: '',
  });

  await pushNotification({
    recipientRoles: status === 'FOUNDER_REVIEW' ? ['FOUNDER', 'HR'] : ['HR'],
    recipientUserIds: [rec.staffId],
    division,
    category: status === 'FOUNDER_REVIEW' ? 'APPROVAL' : 'CREATE',
    type: status === 'FOUNDER_REVIEW' ? 'PAYROLL_REVIEW' : 'PAYROLL_DRAFTED',
    title: status === 'FOUNDER_REVIEW' ? 'Payroll Awaiting Founder Approval' : 'Payroll Draft Created',
    message: `${rec.month} ${rec.year} payroll (${rec.netPayable} INR) prepared for ${emp.name}.`,
    link: status === 'FOUNDER_REVIEW' ? '/approvals' : '/payroll',
  });

  await appendAudit({
    actor: req.user,
    action: 'PAYROLL_DRAFT_CREATED',
    resourceType: 'Payout',
    resourceId: rec.id,
    metadata: `Created ${rec.status} for ${emp.name} (${rec.month} ${rec.year})`,
    req,
  });

  return res.status(201).json({ data: rec.toJSON(), message: 'Payroll draft created.' });
});

export const transitionPayrollStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { nextStatus, comment = '' } = req.body;

  const rec = await Payroll.findById(id);
  if (!rec) throw new ApiError(404, 'Payroll record not found.');

  if (nextStatus === 'FOUNDER_REVIEW') {
    if (!hasPermission(req.user, PERMISSIONS.PAYROLL_DRAFT)) {
      throw new ApiError(403, 'Only HR or Founder can submit drafts for Founder review.');
    }
    if (rec.status === 'PAID') {
      throw new ApiError(409, 'Cannot alter an already paid record.');
    }
    rec.status = 'FOUNDER_REVIEW';
    await rec.save();

    await pushNotification({
      recipientRoles: ['FOUNDER'],
      division: rec.division || 'ALL',
      category: 'APPROVAL',
      type: 'PAYROLL_REVIEW',
      title: 'Payroll Submitted for Approval',
      message: `${rec.employeeName} (${rec.month} ${rec.year} — ₹${rec.netPayable}) requires Founder sign-off.`,
      link: '/approvals',
    });
  } else if (['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'REJECTED', 'ON_HOLD'].includes(nextStatus)) {
    if (!hasPermission(req.user, PERMISSIONS.PAYROLL_APPROVE)) {
      throw new ApiError(403, 'Only Founder can approve, hold, or reject payroll.');
    }
    if (rec.status === 'PAID') {
      throw new ApiError(409, 'Cannot alter an already paid record.');
    }
    rec.status = nextStatus;
    if (comment) rec.founderComment = comment;
    await rec.save();

    if (nextStatus === 'FOUNDER_APPROVED' || nextStatus === 'READY_FOR_PAYOUT') {
      await pushNotification({
        recipientRoles: ['PAYOUT', 'HR', 'FOUNDER'],
        recipientUserIds: [rec.staffId],
        division: 'ALL',
        category: 'FINANCE',
        type: 'PAYROLL_APPROVED',
        title: 'Payroll Approved for Disbursement',
        message: `${rec.employeeName} (${rec.month} ${rec.year}) approved for payout.`,
        link: '/payouts',
      });
    } else {
      await pushNotification({
        recipientRoles: ['HR', 'FOUNDER'],
        recipientUserIds: [rec.staffId],
        division: rec.division || 'ALL',
        category: 'STATUS',
        type: `PAYROLL_${nextStatus}`,
        title: `Payroll Marked ${nextStatus}`,
        message: `${rec.employeeName} (${rec.month} ${rec.year}) set to ${nextStatus}${
          comment ? `: ${comment}` : '.'
        }`,
        link: '/payroll',
      });
    }
  } else {
    throw new ApiError(400, 'Invalid payroll state transition.');
  }

  await appendAudit({
    actor: req.user,
    action: `PAYROLL_${nextStatus}`,
    resourceType: 'Payout',
    resourceId: rec.id,
    metadata: `${rec.employeeName}: ${nextStatus}${comment ? ` — ${comment}` : ''}`,
    req,
  });

  return res.json({ data: rec.toJSON(), message: `Payroll transitioned to ${nextStatus}.` });
});

export const disbursePayout = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { transactionId, paymentDate } = req.body;
  const cleanTxn = String(transactionId || '').trim().toUpperCase();

  if (!cleanTxn) {
    throw new ApiError(400, 'Unique UTR / Transaction ID is mandatory.');
  }

  const existing = await Payroll.findById(id);
  if (!existing) throw new ApiError(404, 'Payroll record not found.');
  if (existing.status === 'PAID') {
    throw new ApiError(409, 'Duplicate disbursement blocked: This salary has already been PAID.');
  }
  if (!['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'].includes(existing.status)) {
    throw new ApiError(400, 'Disbursement blocked: Founder approval is required before payout.');
  }

  const dupTxn = await Payroll.findOne({ _id: { $ne: id }, transactionId: cleanTxn });
  if (dupTxn) {
    throw new ApiError(409, `Duplicate Transaction ID blocked: ${cleanTxn} is already used.`);
  }

  const paidAt = paymentDate ? new Date(paymentDate).toISOString() : new Date().toISOString();
  const updated = await Payroll.findOneAndUpdate(
    {
      _id: id,
      status: { $in: ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'] },
    },
    {
      $set: {
        status: 'PAID',
        transactionId: cleanTxn,
        paidBy: req.user.id,
        paidAt,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(409, 'Payroll disbursement state changed concurrently. Refresh and retry.');
  }

  await pushNotification({
    recipientRoles: ['FOUNDER', 'HR', 'PAYOUT'],
    recipientUserIds: [updated.staffId],
    division: 'ALL',
    category: 'COMPLETE',
    type: 'SALARY_PAID',
    title: 'Salary Disbursed (PAID)',
    message: `${updated.month} ${updated.year} salary for ${updated.employeeName} marked PAID (${cleanTxn}).`,
    link: '/payouts',
  });

  await appendAudit({
    actor: req.user,
    action: 'SALARY_PAID',
    resourceType: 'Payout',
    resourceId: updated.id,
    metadata: `Disbursed ₹${updated.netPayable} to ${updated.employeeName} via ${cleanTxn}`,
    req,
  });

  return res.json({ data: updated.toJSON(), message: 'Salary marked PAID.' });
});

export const deletePayroll = asyncHandler(async (req, res) => {
  const payroll = await Payroll.findById(req.params.id);
  if (!payroll) throw new ApiError(404, 'Payroll record not found.');

  if (payroll.status === 'PAID') {
    throw new ApiError(400, 'Cannot delete a PAID payroll with disbursed UTR.');
  }

  const canDelete =
    hasPermission(req.user, PERMISSIONS.PAYROLL_APPROVE) ||
    (hasPermission(req.user, PERMISSIONS.PAYROLL_DRAFT) &&
      ['HR_DRAFT', 'REJECTED', 'CANCELLED'].includes(payroll.status));
  if (!canDelete) {
    throw new ApiError(403, 'Permission denied to delete this payroll record.');
  }

  await Payroll.deleteOne({ _id: payroll.id });
  await appendAudit({
    actor: req.user,
    action: 'PAYROLL_DELETED',
    resourceType: 'Payroll',
    resourceId: payroll.id,
    metadata: `Deleted ${payroll.month} ${payroll.year} payroll (${payroll.employeeName})`,
    req,
  });

  return res.json({ data: { id: payroll.id, deleted: true }, message: 'Payroll record deleted.' });
});
