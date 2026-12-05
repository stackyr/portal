import { ApiError } from '../middleware/errorHandler.js';
import {
  App,
  AuditLog,
  LeaveRequest,
  LibraryItem,
  Payroll,
  Quotation,
  Task,
  Workspace,
} from '../models/index.js';
import {
  canAccessApprovalsHub,
  canAccessDivision,
  hasPermission,
  PERMISSIONS,
  ROLES,
} from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';

export const getApprovalsQueue = asyncHandler(async (req, res) => {
  const viewer = req.user;
  const workspaces = (await Workspace.find().lean()).map((w) => ({ ...w, id: String(w._id) }));

  if (!canAccessApprovalsHub(viewer, workspaces)) {
    throw new ApiError(403, 'You do not have access to the Approvals Hub.');
  }

  const wsMap = new Map(workspaces.map((w) => [w.id, w]));

  const [
    reviewTasks,
    pendingLibrary,
    pendingLeaves,
    pendingPayrolls,
    pendingQuotations,
    pendingReleases,
    recentHistory,
  ] = await Promise.all([
    Task.find({ status: 'REVIEW' }).sort({ createdAt: -1 }),
    hasPermission(viewer, PERMISSIONS.LIBRARY_PUBLISH)
      ? LibraryItem.find({
          $or: [{ approvalStatus: 'PENDING_APPROVAL' }, { isPublished: false }],
        }).sort({ createdAt: -1 })
      : Promise.resolve([]),
    hasPermission(viewer, PERMISSIONS.LEAVE_APPROVE)
      ? LeaveRequest.find({ status: 'PENDING' }).sort({ createdAt: -1 })
      : Promise.resolve([]),
    hasPermission(viewer, PERMISSIONS.PAYROLL_APPROVE)
      ? Payroll.find({ status: 'FOUNDER_REVIEW' }).sort({ createdAt: -1 })
      : Promise.resolve([]),
    hasPermission(viewer, PERMISSIONS.QUOTATION_APPROVE)
      ? Quotation.find({ status: 'PENDING_FOUNDER' }).sort({ createdAt: -1 })
      : Promise.resolve([]),
    hasPermission(viewer, PERMISSIONS.RELEASE_APPROVE)
      ? App.find({ founderReleaseApproved: false }).sort({ createdAt: -1 })
      : Promise.resolve([]),
    AuditLog.find({
      action: {
        $in: [
          'TASK_APPROVED',
          'TASK_REVISION_REQUESTED',
          'LIBRARY_APPROVED',
          'LIBRARY_REJECTED',
          'LEAVE_APPROVED',
          'LEAVE_REJECTED',
          'PAYROLL_FOUNDER_APPROVED',
          'PAYROLL_REJECTED',
          'QUOTATION_APPROVED',
          'QUOTATION_REJECTED',
          'RELEASE_APPROVED',
        ],
      },
    })
      .sort({ timestamp: -1 })
      .limit(30),
  ]);

  const tasks = reviewTasks
    .map((t) => t.toJSON())
    .filter((t) => {
      const ws = wsMap.get(t.workspaceId);
      if (!ws) return false;
      if (viewer.role === ROLES.FOUNDER) return true;
      if (viewer.role === ROLES.ADMIN) return canAccessDivision(viewer, ws.division);
      return ws.teamLeaderId === viewer.id;
    });

  const libraryItems = pendingLibrary
    .map((l) => l.toJSON())
    .filter((l) => canAccessDivision(viewer, l.division));

  const leaves = pendingLeaves
    .map((lv) => lv.toJSON())
    .filter((lv) => canAccessDivision(viewer, lv.division));

  const payrolls = pendingPayrolls.map((p) => p.toJSON());
  const quotations = canAccessDivision(viewer, 'WEB')
    ? pendingQuotations.map((q) => q.toJSON())
    : [];
  const releases = pendingReleases.map((r) => r.toJSON());

  const totalPending =
    tasks.length +
    libraryItems.length +
    leaves.length +
    payrolls.length +
    quotations.length +
    releases.length;

  return res.json({
    data: {
      totalPending,
      tasks,
      libraryItems,
      leaves,
      payrolls,
      quotations,
      releases,
      history: recentHistory.map((h) => h.toJSON()),
    },
  });
});
