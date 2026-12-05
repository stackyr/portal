import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { uploadObject } from '../config/storage.js';
import { ApiError } from '../middleware/errorHandler.js';
import { Attendance, User, Workspace } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import {
  canViewEmployeeProfile,
  canViewEmployeeSalary,
  hasPermission,
  PERMISSIONS,
  ROLES,
} from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

function formatSafeEmployee(viewer, targetJson) {
  return canViewEmployeeSalary(viewer, targetJson)
    ? targetJson
    : { ...targetJson, baseSalary: null };
}

export const listEmployees = asyncHandler(async (req, res) => {
  const [userDocs, workspaceDocs] = await Promise.all([
    User.find().sort({ employeeId: 1 }),
    Workspace.find().select('memberIds').lean(),
  ]);

  const list = userDocs
    .map((u) => u.toJSON())
    .filter((u) => canViewEmployeeProfile(req.user, u, workspaceDocs))
    .map((u) => formatSafeEmployee(req.user, u));

  return res.json({ data: list });
});

export const getEmployeeById = asyncHandler(async (req, res) => {
  const [targetDoc, workspaceDocs] = await Promise.all([
    User.findById(req.params.id),
    Workspace.find().select('memberIds').lean(),
  ]);
  if (!targetDoc) throw new ApiError(404, 'Employee not found.');

  const target = targetDoc.toJSON();
  if (!canViewEmployeeProfile(req.user, target, workspaceDocs)) {
    throw new ApiError(403, 'Access denied to this employee profile.');
  }

  const canSeeAttendance =
    req.user.id === target.id || hasPermission(req.user, PERMISSIONS.ATTENDANCE_MANAGE);
  const recentAttendance = canSeeAttendance
    ? (await Attendance.find({ userId: target.id }).sort({ date: -1 }).limit(14)).map((a) =>
        a.toJSON()
      )
    : undefined;

  return res.json({
    data: {
      ...formatSafeEmployee(req.user, target),
      ...(recentAttendance !== undefined ? { recentAttendance } : {}),
    },
  });
});

export const createEmployee = asyncHandler(async (req, res) => {
  const payload = req.body;
  const normalizedEmail = payload.email.trim().toLowerCase();
  const exists = await User.findOne({ email: normalizedEmail });
  if (exists) {
    throw new ApiError(409, 'An employee with this email already exists.');
  }

  const totalUsers = await User.countDocuments();
  const nextNum = String(totalUsers + 1).padStart(4, '0');
  const role = payload.role || ROLES.STAFF;

  const passwordHash = await bcrypt.hash(payload.password || 'password123', env.isTest ? 4 : 10);

  const created = await User.create({
    _id: uid('usr'),
    employeeId: `STK-${nextNum}`,
    name: payload.name.trim(),
    email: normalizedEmail,
    passwordHash,
    role,
    division: payload.division || 'WEB',
    assignedDivisions: payload.assignedDivisions || [payload.division || 'WEB'],
    designation: payload.designation || 'Developer',
    baseSalary: Number(payload.baseSalary) || 60000,
    status: payload.status || 'ACTIVE',
    twoFactorEnabled: role === ROLES.FOUNDER || role === ROLES.PAYOUT,
    joinedAt: payload.joinedAt || new Date().toISOString().slice(0, 10),
    phone: payload.phone || '+91 98200 00000',
    avatarColor: payload.avatarColor || '#22D3EE',
    profileImage: payload.profileImage || '',
  });

  const safe = created.toJSON();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'HR', 'ADMIN'],
    recipientUserIds: [safe.id],
    division: safe.division,
    category: 'CREATE',
    type: 'EMPLOYEE_CREATED',
    title: 'New Team Member Onboarded',
    message: `${req.user.name} added ${safe.name} (${safe.designation}) as ${safe.role}.`,
    link: `/employees/${safe.id}`,
  });

  await appendAudit({
    actor: req.user,
    action: 'EMPLOYEE_CREATED',
    resourceType: 'User',
    resourceId: safe.id,
    metadata: `Onboarded ${safe.name} (${safe.employeeId}) as ${safe.role}`,
    req,
  });

  return res.status(201).json({
    data: formatSafeEmployee(req.user, safe),
    message: 'Employee onboarded successfully.',
  });
});

export const updateEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const isManage = hasPermission(req.user, PERMISSIONS.EMPLOYEE_MANAGE);
  if (!isManage && req.user.id !== id) {
    throw new ApiError(403, 'Permission denied to update employee profile.');
  }

  const targetDoc = await User.findById(id);
  if (!targetDoc) throw new ApiError(404, 'Employee not found.');

  const updates = { ...req.body };

  if (updates.baseSalary !== undefined && !hasPermission(req.user, PERMISSIONS.SALARY_MANAGE)) {
    throw new ApiError(403, 'Only HR or Founder can modify employee compensation.');
  }
  if (updates.role !== undefined && req.user.role !== ROLES.FOUNDER) {
    throw new ApiError(403, 'Only Founder can change employee roles.');
  }

  // Never allow client overwrite of auth hashes through profile endpoint
  delete updates.passwordHash;
  delete updates.totpSecretEncrypted;
  delete updates.password;

  const prevRole = targetDoc.role;
  const prevName = targetDoc.name;

  Object.assign(targetDoc, updates);
  await targetDoc.save();
  const safe = targetDoc.toJSON();

  if (updates.role && updates.role !== prevRole) {
    await appendAudit({
      actor: req.user,
      action: 'ROLE_CHANGED',
      resourceType: 'User',
      resourceId: id,
      metadata: `Role changed from ${prevRole} to ${updates.role}`,
      req,
    });
    await pushNotification({
      recipientRoles: ['FOUNDER', 'HR'],
      recipientUserIds: [id],
      division: safe.division,
      category: 'STATUS',
      type: 'ROLE_CHANGED',
      title: 'Employee Role Updated',
      message: `${prevName} role updated from ${prevRole} to ${updates.role}.`,
      link: `/employees/${id}`,
    });
  } else {
    await appendAudit({
      actor: req.user,
      action: 'EMPLOYEE_UPDATED',
      resourceType: 'User',
      resourceId: id,
      metadata: `Updated profile for ${prevName}`,
      req,
    });
    await pushNotification({
      recipientRoles: ['FOUNDER', 'HR'],
      recipientUserIds: [id],
      division: safe.division,
      category: 'STATUS',
      type: 'EMPLOYEE_UPDATED',
      title: 'Profile Updated',
      message: `${req.user.name} updated profile details for ${prevName}.`,
      link: `/employees/${id}`,
    });
  }

  return res.json({
    data: formatSafeEmployee(req.user, safe),
    message: 'Employee updated.',
  });
});

export const uploadEmployeeAvatar = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const isManage = hasPermission(req.user, PERMISSIONS.EMPLOYEE_MANAGE);
  if (!isManage && req.user.id !== id) {
    throw new ApiError(403, 'Permission denied to update employee avatar.');
  }
  if (!req.file?.buffer) {
    throw new ApiError(400, 'Avatar image file is required.');
  }

  const targetDoc = await User.findById(id);
  if (!targetDoc) throw new ApiError(404, 'Employee not found.');

  const uploaded = await uploadObject({
    key: `avatars/${id}_${Date.now()}`,
    buffer: req.file.buffer,
    contentType: req.file.mimetype,
    resourceType: 'image',
  });

  targetDoc.profileImage = uploaded.url;
  await targetDoc.save();

  await appendAudit({
    actor: req.user,
    action: 'EMPLOYEE_AVATAR_UPDATED',
    resourceType: 'User',
    resourceId: id,
    metadata: `Uploaded profile avatar (${uploaded.driver}) for ${targetDoc.name}`,
    req,
  });

  return res.json({
    data: formatSafeEmployee(req.user, targetDoc.toJSON()),
    message: 'Avatar uploaded successfully.',
  });
});
