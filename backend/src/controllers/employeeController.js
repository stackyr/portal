import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { uploadObject } from '../config/storage.js';
import { ApiError } from '../middleware/errorHandler.js';
import { Attendance, User, Workspace } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { sendPortalEmailInBackground } from '../services/emailService.js';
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
  const hasExplicitPassword = Boolean(payload.password && String(payload.password).trim());
  const rawInitialSecret = hasExplicitPassword
    ? String(payload.password)
    : crypto.randomBytes(32).toString('hex');

  const passwordHash = await bcrypt.hash(rawInitialSecret, env.isTest ? 4 : 10);

  const created = await User.create({
    _id: uid('usr'),
    employeeId: `STK-${nextNum}`,
    name: payload.name.trim(),
    email: normalizedEmail,
    passwordHash,
    needsPasswordSetup: !hasExplicitPassword,
    role,
    division: payload.division || 'WEB',
    assignedDivisions: payload.assignedDivisions || [payload.division || 'WEB'],
    designation: payload.designation || 'Developer',
    baseSalary: Number(payload.baseSalary) || 60000,
    status: payload.status || 'ACTIVE',
    twoFactorEnabled: false,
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

  if (!hasExplicitPassword) {
    await sendPortalEmailInBackground({
      to: [safe.email],
      subject: '[STACKYR Onboarding] Your Workspace Account Is Ready — Create Password',
      headline: 'Welcome to STACKYR OS',
      badgeText: 'ONBOARDING',
      templateKey: 'SYSTEM_NOTIFICATION',
      category: 'SECURITY',
      priority: 'HIGH',
      bodyText: `Hi ${safe.name}, your STACKYR OS account (${safe.employeeId}) has been created by ${req.user.name}. Open the Create Password link on the login page with ${safe.email} to verify via email OTP and set your password.`,
      highlights: [
        { label: 'Employee ID', value: safe.employeeId },
        { label: 'Role & Division', value: `${safe.role} • ${safe.division}` },
        { label: 'Login Email', value: safe.email },
      ],
      ctaLabel: 'Create Your Password',
      ctaPath: `/create-password?email=${encodeURIComponent(safe.email)}`,
      sentByUser: req.user,
      metadataSummary: `Onboarding password setup invite for ${safe.id}`,
      forceSend: true,
    });
  }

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

  const body = req.body || {};

  if (body.baseSalary !== undefined && !hasPermission(req.user, PERMISSIONS.SALARY_MANAGE)) {
    throw new ApiError(403, 'Only HR or Founder can modify employee compensation.');
  }
  if (body.role !== undefined && req.user.role !== ROLES.FOUNDER) {
    throw new ApiError(403, 'Only Founder can change employee roles.');
  }
  if (body.permissions !== undefined && req.user.role !== ROLES.FOUNDER) {
    throw new ApiError(403, 'Only Founder can modify custom employee permissions.');
  }
  if (
    !isManage &&
    (body.status !== undefined ||
      body.division !== undefined ||
      body.assignedDivisions !== undefined ||
      body.designation !== undefined)
  ) {
    throw new ApiError(403, 'Only HR, Admin, or Founder can update employment status or division.');
  }
  if (targetDoc.role === ROLES.FOUNDER && req.user.role !== ROLES.FOUNDER && body.status !== undefined) {
    throw new ApiError(403, 'Only Founder can change the Founder account status.');
  }

  const selfEditable = ['name', 'phone', 'profileImage', 'twoFactorEnabled'];
  const manageEditable = ['designation', 'division', 'assignedDivisions', 'status'];
  const updates = {};

  for (const key of selfEditable) {
    if (body[key] !== undefined) updates[key] = body[key];
  }
  if (isManage) {
    for (const key of manageEditable) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
  }
  if (hasPermission(req.user, PERMISSIONS.SALARY_MANAGE) && body.baseSalary !== undefined) {
    updates.baseSalary = Number(body.baseSalary);
  }
  if (req.user.role === ROLES.FOUNDER) {
    if (body.role !== undefined) updates.role = body.role;
    if (body.permissions !== undefined) updates.permissions = body.permissions;
  }
  if (body.email !== undefined) {
    updates.email = body.email;
  }

  const resultingRole = updates.role || targetDoc.role;
  if (
    updates.twoFactorEnabled === false &&
    (resultingRole === ROLES.FOUNDER || resultingRole === ROLES.PAYOUT)
  ) {
    throw new ApiError(400, 'TOTP 2FA cannot be disabled for Founder or Payout roles.');
  }

  const prevRole = targetDoc.role;
  const prevName = targetDoc.name;
  const prevEmail = targetDoc.email;

  if (updates.email !== undefined) {
    const nextEmail = String(updates.email).trim().toLowerCase();
    if (nextEmail !== prevEmail) {
      if (req.user.role !== ROLES.FOUNDER && req.user.role !== ROLES.ADMIN) {
        throw new ApiError(403, 'Only Founder or Admin can change login email addresses.');
      }
      if (targetDoc.role === ROLES.FOUNDER && req.user.role !== ROLES.FOUNDER) {
        throw new ApiError(403, 'Only Founder can modify the Founder login email address.');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
        throw new ApiError(400, 'Please provide a valid login email address.');
      }
      const duplicate = await User.findOne({ email: nextEmail, _id: { $ne: id } }).lean();
      if (duplicate) {
        throw new ApiError(409, 'Another user is already registered with this login email.');
      }
      updates.email = nextEmail;
      if (req.user.id !== id) {
        targetDoc.tokenVersion = Number(targetDoc.tokenVersion || 0) + 1;
      }
    } else {
      delete updates.email;
    }
  }

  Object.assign(targetDoc, updates);
  await targetDoc.save();
  const safe = targetDoc.toJSON();

  if (safe.email !== prevEmail) {
    await appendAudit({
      actor: req.user,
      action: 'LOGIN_EMAIL_CHANGED',
      resourceType: 'User',
      resourceId: id,
      metadata: `Login email changed from ${prevEmail} to ${safe.email}`,
      req,
    });
    await pushNotification({
      recipientRoles: ['FOUNDER'],
      recipientUserIds: [id],
      division: safe.division,
      category: 'STATUS',
      type: 'LOGIN_EMAIL_CHANGED',
      title: 'Login Email Address Updated',
      message: `${req.user.name} (${req.user.role}) updated login email for ${safe.name} from ${prevEmail} to ${safe.email}.`,
      link: req.user.id === id ? '/settings/profile' : `/employees/${id}`,
      emailPriority: 'HIGH',
      sendEmail: false,
    });
    await sendPortalEmailInBackground({
      to: [prevEmail, safe.email],
      subject: '[STACKYR Security] Login Email Address Updated',
      headline: 'Your Account Login Email Was Updated',
      badgeText: 'SECURITY UPDATE',
      templateKey: 'SECURITY_ADVISORY',
      category: 'SECURITY',
      priority: 'HIGH',
      bodyText: `${req.user.name} (${req.user.role}) updated the login email for ${safe.name}. Future sign-ins must use ${safe.email}.`,
      highlights: [
        { label: 'Previous Email', value: prevEmail },
        { label: 'New Login Email', value: safe.email },
        { label: 'Changed By', value: `${req.user.name} (${req.user.role})` },
      ],
      ctaLabel: 'Open Profile Settings',
      ctaPath: '/settings/profile',
      sentByUser: req.user,
      metadataSummary: `Login email updated for ${safe.id}`,
    });
  } else if (updates.role && updates.role !== prevRole) {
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

export const deleteEmployee = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (req.user.role !== ROLES.FOUNDER) {
    throw new ApiError(403, 'Only Founder can remove employees.');
  }
  if (req.user.id === id) {
    throw new ApiError(400, 'Cannot delete your own active Founder account.');
  }
  const targetDoc = await User.findById(id);
  if (!targetDoc) throw new ApiError(404, 'Employee not found.');
  if (targetDoc.role === ROLES.FOUNDER) {
    throw new ApiError(403, 'Founder accounts cannot be deleted.');
  }

  await User.deleteOne({ _id: targetDoc.id });
  await appendAudit({
    actor: req.user,
    action: 'EMPLOYEE_DELETED',
    resourceType: 'User',
    resourceId: targetDoc.id,
    metadata: `Removed employee ${targetDoc.name} (${targetDoc.employeeId})`,
    req,
  });

  return res.json({ data: { id: targetDoc.id, deleted: true }, message: 'Employee removed.' });
});
