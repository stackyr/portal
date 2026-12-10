import { ApiError } from '../middleware/errorHandler.js';
import { Task, Workspace } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { recalcWorkspaceProgress } from '../services/workspaceService.js';
import { canAccessDivision, ROLES } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

export const listTasks = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.workspaceId) filter.workspaceId = req.query.workspaceId;

  const [tasks, workspaces] = await Promise.all([
    Task.find(filter).sort({ createdAt: -1 }),
    Workspace.find().lean(),
  ]);
  const wsMap = new Map(workspaces.map((w) => [String(w._id), w]));

  const visible = tasks
    .map((t) => t.toJSON())
    .filter((t) => {
      const ws = wsMap.get(t.workspaceId);
      if (!ws) return req.user.role === ROLES.FOUNDER;
      if (!canAccessDivision(req.user, ws.division)) return false;
      if (req.user.role === ROLES.STAFF) {
        return (ws.memberIds || []).includes(req.user.id);
      }
      return true;
    });

  return res.json({ data: visible });
});

export const createTask = asyncHandler(async (req, res) => {
  const payload = req.body;
  const ws = await Workspace.findById(payload.workspaceId);
  if (!ws) throw new ApiError(404, 'Target workspace not found.');
  if (!canAccessDivision(req.user, ws.division)) {
    throw new ApiError(403, 'Unauthorized division for task creation.');
  }

  const task = await Task.create({
    _id: uid('tsk'),
    workspaceId: payload.workspaceId,
    title: payload.title.trim(),
    description: payload.description || '',
    assignedTo: payload.assignedTo || req.user.id,
    createdBy: req.user.id,
    priority: payload.priority || 'MEDIUM',
    status: payload.status || 'TODO',
    reviewStatus: 'NONE',
    dueDate: payload.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
    comments: [],
    attachments: payload.attachments || [],
    activityHistory: [`Created by ${req.user.name}`],
  });

  await recalcWorkspaceProgress(ws.id);

  await pushNotification({
    recipientRoles: ['ADMIN', 'FOUNDER'],
    recipientUserIds: [task.assignedTo, ws.teamLeaderId].filter(Boolean),
    division: ws.division,
    category: 'CREATE',
    type: 'TASK_ASSIGNED',
    title: 'New Task Created & Assigned',
    message: `"${task.title}" (${task.priority}) created in ${ws.name}.`,
    link: `/tasks/${task.id}`,
  });

  return res.status(201).json({ data: task.toJSON(), message: 'Task created.' });
});

export const updateTaskStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status: newStatus, note = '' } = req.body;

  const task = await Task.findById(id);
  if (!task) throw new ApiError(404, 'Task not found.');

  const ws = await Workspace.findById(task.workspaceId);
  if (ws && !canAccessDivision(req.user, ws.division)) {
    throw new ApiError(403, 'Unauthorized division access.');
  }

  const isReviewer =
    req.user.role === ROLES.FOUNDER ||
    req.user.role === ROLES.ADMIN ||
    (ws && ws.teamLeaderId === req.user.id);

  if (req.user.role === ROLES.STAFF && ws && !(ws.memberIds || []).includes(req.user.id)) {
    throw new ApiError(403, 'Staff can only update tasks in assigned workspaces.');
  }

  if (task.status === newStatus) {
    return res.json({ data: task.toJSON() });
  }

  if (!isReviewer) {
    if (newStatus === 'DONE') {
      throw new ApiError(
        403,
        'Approval required: Submit task to REVIEW first. Only Admin, Team Lead, or Founder can mark DONE.'
      );
    }
    if (task.status === 'TODO' && newStatus === 'REVIEW') {
      throw new ApiError(400, 'Move task to IN_PROGRESS before submitting for REVIEW.');
    }
    if (task.status === 'DONE') {
      throw new ApiError(403, 'Completed & approved tasks cannot be reopened by Staff.');
    }
  }

  const prevStatus = task.status;
  task.status = newStatus;

  if (newStatus === 'REVIEW') {
    task.reviewStatus = 'PENDING_REVIEW';
    if (note) task.reviewComment = note;
    await pushNotification({
      recipientRoles: ['ADMIN', 'FOUNDER'],
      recipientUserIds: ws?.teamLeaderId ? [ws.teamLeaderId] : [],
      division: ws?.division || 'ALL',
      category: 'APPROVAL',
      type: 'TASK_REVIEW',
      title: 'Task Review Approval Needed',
      message: `${req.user.name} submitted "${task.title}" for completion review.`,
      link: '/approvals',
    });
  } else if (newStatus === 'DONE') {
    task.reviewStatus = 'APPROVED';
    task.reviewedBy = req.user.id;
    task.reviewedAt = new Date().toISOString();
    if (note) task.reviewComment = note;
    await appendAudit({
      actor: req.user,
      action: 'TASK_APPROVED',
      resourceType: 'Task',
      resourceId: task.id,
      metadata: `Approved completion of "${task.title}"`,
      req,
    });
    await pushNotification({
      recipientRoles: ['ADMIN', 'FOUNDER'],
      recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
      division: ws?.division || 'ALL',
      category: 'COMPLETE',
      type: 'TASK_COMPLETED',
      title: 'Task Approved & Completed',
      message: `${req.user.name} approved "${task.title}" as DONE.`,
      link: `/tasks/${task.id}`,
    });
  } else if (prevStatus === 'REVIEW' && newStatus === 'IN_PROGRESS') {
    task.reviewStatus = isReviewer ? 'REVISION_REQUIRED' : 'NONE';
    if (note) task.reviewComment = note;
    await pushNotification({
      recipientRoles: ['ADMIN'],
      recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
      division: ws?.division || 'ALL',
      category: 'STATUS',
      type: 'TASK_STATUS_CHANGED',
      title: 'Task Moved to In Progress',
      message: `${req.user.name} moved "${task.title}" back to IN_PROGRESS.`,
      link: `/tasks/${task.id}`,
    });
  } else {
    task.reviewStatus = 'NONE';
    await pushNotification({
      recipientRoles: ['ADMIN'],
      recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
      division: ws?.division || 'ALL',
      category: 'STATUS',
      type: 'TASK_STATUS_CHANGED',
      title: `Task Status: ${newStatus}`,
      message: `${req.user.name} moved "${task.title}" from ${prevStatus} to ${newStatus}.`,
      link: `/tasks/${task.id}`,
    });
  }

  task.activityHistory.push(
    `${prevStatus} → ${newStatus} by ${req.user.name}${note ? ` ("${note}")` : ''} (${new Date().toLocaleDateString('en-IN')})`
  );
  await task.save();
  await recalcWorkspaceProgress(task.workspaceId);

  return res.json({ data: task.toJSON(), message: `Task status updated to ${newStatus}.` });
});

export const reviewTask = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { decision, comment = '' } = req.body;

  const task = await Task.findById(id);
  if (!task) throw new ApiError(404, 'Task not found.');
  const ws = await Workspace.findById(task.workspaceId);

  const isReviewer =
    req.user.role === ROLES.FOUNDER ||
    req.user.role === ROLES.ADMIN ||
    (ws && ws.teamLeaderId === req.user.id);

  if (!isReviewer) {
    throw new ApiError(
      403,
      'Only Admin, Project Lead, or Founder can approve or reject task completion.'
    );
  }

  if (decision === 'APPROVED') {
    req.body = { status: 'DONE', note: comment || 'Verified & approved' };
    return updateTaskStatus(req, res);
  }

  task.status = 'IN_PROGRESS';
  task.reviewStatus = 'REVISION_REQUIRED';
  task.reviewComment = comment || 'Revision requested by reviewer.';
  task.reviewedBy = req.user.id;
  task.reviewedAt = new Date().toISOString();
  task.activityHistory.push(
    `Revision requested by ${req.user.name}: "${task.reviewComment}" (${new Date().toLocaleDateString('en-IN')})`
  );
  await task.save();

  await pushNotification({
    recipientRoles: ['ADMIN', 'FOUNDER'],
    recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
    division: ws?.division || 'ALL',
    category: 'STATUS',
    type: 'TASK_REVISION',
    title: 'Task Returned for Revision',
    message: `${req.user.name} returned "${task.title}" to IN_PROGRESS: ${task.reviewComment}`,
    link: `/tasks/${task.id}`,
  });

  await appendAudit({
    actor: req.user,
    action: 'TASK_REVISION_REQUESTED',
    resourceType: 'Task',
    resourceId: task.id,
    metadata: `Returned "${task.title}" for revision`,
    req,
  });

  await recalcWorkspaceProgress(task.workspaceId);
  return res.json({ data: task.toJSON(), message: 'Task returned for revision.' });
});

export const addTaskComment = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found.');

  const ws = await Workspace.findById(task.workspaceId);
  if (ws && !canAccessDivision(req.user, ws.division)) {
    throw new ApiError(403, 'Unauthorized division access.');
  }
  if (req.user.role === ROLES.STAFF && ws && !(ws.memberIds || []).includes(req.user.id)) {
    throw new ApiError(403, 'Staff can only comment on tasks in assigned workspaces.');
  }

  task.comments.push({
    id: uid('cmt'),
    authorId: req.user.id,
    text: req.body.text.trim(),
    createdAt: new Date().toISOString(),
  });
  task.activityHistory.push(`Comment added by ${req.user.name}`);
  await task.save();

  return res.status(201).json({ data: task.toJSON(), message: 'Comment added.' });
});

export const deleteTask = asyncHandler(async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) throw new ApiError(404, 'Task not found.');

  await Task.deleteOne({ _id: task.id });
  if (task.workspaceId) {
    await recalcWorkspaceProgress(task.workspaceId);
  }

  await appendAudit({
    actor: req.user,
    action: 'TASK_DELETED',
    resourceType: 'Task',
    resourceId: task.id,
    metadata: `Deleted task "${task.title}"`,
    req,
  });

  return res.json({ data: { id: task.id, deleted: true }, message: 'Task deleted.' });
});
