import { ApiError } from '../middleware/errorHandler.js';
import { Task, Workspace } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { canAccessDivision, ROLES } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

export const listWorkspaces = asyncHandler(async (req, res) => {
  const docs = await Workspace.find().sort({ createdAt: -1 });
  const list = docs
    .map((d) => d.toJSON())
    .filter((w) => {
      if (!canAccessDivision(req.user, w.division)) return false;
      if (req.user.role === ROLES.STAFF) {
        return (w.memberIds || []).includes(req.user.id);
      }
      return true;
    });
  return res.json({ data: list });
});

export const getWorkspaceById = asyncHandler(async (req, res) => {
  const doc = await Workspace.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Workspace not found.');

  const ws = doc.toJSON();
  if (!canAccessDivision(req.user, ws.division)) {
    throw new ApiError(403, 'Unauthorized division access.');
  }
  if (req.user.role === ROLES.STAFF && !(ws.memberIds || []).includes(req.user.id)) {
    throw new ApiError(403, 'Staff can only view assigned workspaces.');
  }

  const tasks = (await Task.find({ workspaceId: ws.id }).sort({ createdAt: -1 })).map((t) =>
    t.toJSON()
  );
  return res.json({ data: { workspace: ws, tasks } });
});

export const createWorkspace = asyncHandler(async (req, res) => {
  const payload = req.body;
  if (!canAccessDivision(req.user, payload.division)) {
    throw new ApiError(403, 'Unauthorized division for workspace creation.');
  }

  const ws = await Workspace.create({
    _id: uid('ws'),
    name: payload.name.trim(),
    description: payload.description || '',
    division: payload.division,
    workspaceType: payload.division === 'APPS' ? 'APP_SQUAD' : 'CLIENT_WEB',
    clientOrAppInfo: payload.clientOrAppInfo || '',
    stage: payload.division === 'APPS' ? 'DEVELOPMENT' : 'ACTIVE_DEVELOPMENT',
    teamLeaderId: payload.teamLeaderId || req.user.id,
    memberIds: payload.memberIds?.length ? payload.memberIds : [req.user.id],
    roleAssignments: payload.roleAssignments || {},
    startDate: payload.startDate || new Date().toISOString().slice(0, 10),
    deadline: payload.deadline || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    progressPercent: 0,
    status: 'IN_PROGRESS',
  });

  const json = ws.toJSON();
  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN'],
    recipientUserIds: json.memberIds,
    division: json.division,
    category: 'CREATE',
    type: 'WORKSPACE_CREATED',
    title: 'New Project Workspace Created',
    message: `${req.user.name} launched "${json.name}" (${json.division}) with ${json.memberIds.length} squad members.`,
    link: `/workspaces/${json.id}`,
  });

  await appendAudit({
    actor: req.user,
    action: 'WORKSPACE_CREATED',
    resourceType: 'WorkspaceGroup',
    resourceId: json.id,
    metadata: `Created ${json.division} workspace "${json.name}"`,
    req,
  });

  return res.status(201).json({ data: json, message: 'Workspace created.' });
});

export const updateWorkspace = asyncHandler(async (req, res) => {
  const ws = await Workspace.findById(req.params.id);
  if (!ws) throw new ApiError(404, 'Workspace not found.');

  const canEdit =
    req.user.role === ROLES.FOUNDER ||
    req.user.role === ROLES.ADMIN ||
    ws.teamLeaderId === req.user.id;
  if (!canEdit) {
    throw new ApiError(403, 'Only Admin, Team Leader, or Founder can manage workspace settings.');
  }

  const prevStage = ws.stage;
  const prevStatus = ws.status;
  const updates = req.body;

  if (updates.stage !== undefined) ws.stage = updates.stage;
  if (updates.status !== undefined) ws.status = updates.status;
  if (updates.deadline !== undefined) ws.deadline = updates.deadline;
  if (updates.teamLeaderId !== undefined) ws.teamLeaderId = updates.teamLeaderId;
  if (Array.isArray(updates.memberIds)) ws.memberIds = updates.memberIds;
  if (updates.description !== undefined) ws.description = updates.description;
  if (updates.roleAssignments !== undefined) {
    ws.roleAssignments = updates.roleAssignments;
    ws.markModified('roleAssignments');
  }

  if (ws.stage === 'COMPLETED' || ws.status === 'COMPLETED') {
    ws.status = 'COMPLETED';
  }
  await ws.save();

  const json = ws.toJSON();
  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN'],
    recipientUserIds: json.memberIds,
    division: json.division,
    category: json.status === 'COMPLETED' ? 'COMPLETE' : 'STATUS',
    type: json.status === 'COMPLETED' ? 'WORKSPACE_COMPLETED' : 'WORKSPACE_UPDATED',
    title: json.status === 'COMPLETED' ? 'Project Workspace Completed' : 'Workspace Updated',
    message:
      prevStage !== json.stage || prevStatus !== json.status
        ? `${req.user.name} updated "${json.name}" status/stage (${json.stage} • ${json.status}).`
        : `${req.user.name} updated project configuration for "${json.name}".`,
    link: `/workspaces/${json.id}`,
  });

  await appendAudit({
    actor: req.user,
    action: 'WORKSPACE_UPDATED',
    resourceType: 'WorkspaceGroup',
    resourceId: json.id,
    metadata: `Updated "${json.name}" (${json.stage} • ${json.status})`,
    req,
  });

  return res.json({ data: json, message: 'Workspace updated.' });
});

export const deleteWorkspace = asyncHandler(async (req, res) => {
  const ws = await Workspace.findById(req.params.id);
  if (!ws) throw new ApiError(404, 'Workspace not found.');

  await Promise.all([
    Workspace.deleteOne({ _id: ws.id }),
    Task.deleteMany({ workspaceId: ws.id }),
  ]);

  await appendAudit({
    actor: req.user,
    action: 'WORKSPACE_DELETED',
    resourceType: 'WorkspaceGroup',
    resourceId: ws.id,
    metadata: `Deleted workspace "${ws.name}" (${ws.division}) and child tasks`,
    req,
  });

  return res.json({ data: { id: ws.id, deleted: true }, message: 'Workspace deleted.' });
});
