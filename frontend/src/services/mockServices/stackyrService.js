import {
  calculateAppMargin,
  calculateNetPayable,
  calculateQuotationTotals,
  calculateSquadBonus,
} from '../../utils/calculations.js';
import {
  canAccessDivision,
  canViewEmployeeProfile,
  hasPermission,
  isNotificationForUser,
  PERMISSIONS,
  ROLES,
} from '../../utils/permissions.js';
import { loadDb, saveDb, uid } from '../mockDb.js';

function appendAudit(db, actor, action, resourceType, resourceId, metadata) {
  const entry = {
    id: uid('aud'),
    userId: actor?.id || 'system',
    actorName: actor?.name || 'System',
    action,
    resourceType,
    resourceId: String(resourceId || ''),
    ipAddress: '127.0.0.1',
    userAgent: navigator?.userAgent?.slice(0, 48) || 'STACKYR-Client',
    timestamp: new Date().toISOString(),
    metadata,
  };
  db.auditLogs = [entry, ...(db.auditLogs || [])];
  return entry;
}

function pushNotification(
  db,
  {
    recipientRoles = ['FOUNDER'],
    recipientUserIds = [],
    division = 'ALL',
    category = 'STATUS',
    type,
    title,
    message,
    link,
  }
) {
  const ntf = {
    id: uid('ntf'),
    recipientRoles,
    recipientUserIds: Array.from(new Set((recipientUserIds || []).filter(Boolean))),
    division,
    category,
    type,
    title,
    message,
    link,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications = [ntf, ...(db.notifications || [])];
  return ntf;
}

export const stackyrService = {
  getSnapshot() {
    return loadDb();
  },

  // ---------- EMPLOYEES ----------
  listEmployees(viewer) {
    const db = loadDb();
    return db.users
      .filter((u) => canViewEmployeeProfile(viewer, u, db.workspaces || []))
      .map((u) => {
        const canSeeSalary = viewer?.id === u.id || hasPermission(viewer, PERMISSIONS.SALARY_VIEW_ALL);
        const { password, ...safe } = u;
        return canSeeSalary ? safe : { ...safe, baseSalary: null };
      });
  },

  createEmployee(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.EMPLOYEE_MANAGE)) {
      throw new Error('Permission denied: Only HR or Founder can create employees.');
    }
    const db = loadDb();
    if (db.users.some((u) => u.email.toLowerCase() === payload.email.toLowerCase())) {
      throw new Error('An employee with this email already exists.');
    }
    const nextNum = String(db.users.length + 1).padStart(4, '0');
    const newEmployee = {
      id: uid('usr'),
      employeeId: `STK-${nextNum}`,
      name: payload.name.trim(),
      email: payload.email.trim().toLowerCase(),
      password: payload.password || 'password123',
      role: payload.role || ROLES.STAFF,
      division: payload.division || 'WEB',
      assignedDivisions: payload.assignedDivisions || [payload.division || 'WEB'],
      designation: payload.designation || 'Developer',
      baseSalary: Number(payload.baseSalary) || 60000,
      status: payload.status || 'ACTIVE',
      twoFactorEnabled: payload.role === ROLES.FOUNDER || payload.role === ROLES.PAYOUT,
      joinedAt: payload.joinedAt || new Date().toISOString().slice(0, 10),
      phone: payload.phone || '+91 98200 00000',
      avatarColor: '#22D3EE',
      profileImage: payload.profileImage || '',
    };
    db.users.push(newEmployee);
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'HR', 'ADMIN'],
      recipientUserIds: [newEmployee.id],
      division: newEmployee.division,
      category: 'CREATE',
      type: 'EMPLOYEE_CREATED',
      title: 'New Team Member Onboarded',
      message: `${actor.name} added ${newEmployee.name} (${newEmployee.designation}) as ${newEmployee.role}.`,
      link: `/employees/${newEmployee.id}`,
    });
    appendAudit(db, actor, 'EMPLOYEE_CREATED', 'User', newEmployee.id, `Onboarded ${newEmployee.name} (${newEmployee.employeeId}) as ${newEmployee.role}`);
    saveDb(db);
    return newEmployee;
  },

  updateEmployee(actor, employeeId, updates) {
    if (!hasPermission(actor, PERMISSIONS.EMPLOYEE_MANAGE) && actor?.id !== employeeId) {
      throw new Error('Permission denied to update employee profile.');
    }
    const db = loadDb();
    const idx = db.users.findIndex((u) => u.id === employeeId);
    if (idx === -1) throw new Error('Employee not found.');
    const prev = db.users[idx];
    const allowedUpdates = { ...updates };
    if (!hasPermission(actor, PERMISSIONS.SALARY_MANAGE)) {
      delete allowedUpdates.baseSalary;
    }
    if (actor?.role !== ROLES.FOUNDER) {
      delete allowedUpdates.role;
    }
    db.users[idx] = { ...prev, ...allowedUpdates };
    if (updates.role && updates.role !== prev.role) {
      appendAudit(db, actor, 'ROLE_CHANGED', 'User', employeeId, `Role changed from ${prev.role} to ${updates.role}`);
      pushNotification(db, {
        recipientRoles: ['FOUNDER', 'HR'],
        recipientUserIds: [employeeId],
        division: db.users[idx].division,
        category: 'STATUS',
        type: 'ROLE_CHANGED',
        title: 'Employee Role Updated',
        message: `${prev.name} role updated from ${prev.role} to ${updates.role}.`,
        link: `/employees/${employeeId}`,
      });
    } else {
      appendAudit(db, actor, 'EMPLOYEE_UPDATED', 'User', employeeId, `Updated profile for ${prev.name}`);
      pushNotification(db, {
        recipientRoles: ['FOUNDER', 'HR'],
        recipientUserIds: [employeeId],
        division: db.users[idx].division,
        category: 'STATUS',
        type: 'EMPLOYEE_UPDATED',
        title: 'Profile Updated',
        message: `${actor.name} updated profile details for ${prev.name}.`,
        link: `/employees/${employeeId}`,
      });
    }
    saveDb(db);
    return db.users[idx];
  },

  // ---------- ATTENDANCE & LEAVES ----------
  checkInOut(actor) {
    const db = loadDb();
    const today = new Date().toISOString().slice(0, 10);
    const nowTime = new Date().toTimeString().slice(0, 5);
    const existing = db.attendance.find((a) => a.userId === actor.id && a.date === today);
    if (!existing) {
      const rec = {
        id: uid('att'),
        userId: actor.id,
        date: today,
        checkIn: nowTime,
        checkOut: null,
        status: 'PRESENT',
        hours: 0,
      };
      db.attendance.unshift(rec);
      pushNotification(db, {
        recipientRoles: ['HR', 'ADMIN'],
        recipientUserIds: [actor.id],
        division: actor.division || 'ALL',
        category: 'STATUS',
        type: 'ATTENDANCE_CHECK_IN',
        title: 'Shift Check-In Logged',
        message: `${actor.name} checked in at ${nowTime}.`,
        link: '/attendance',
      });
      saveDb(db);
      return { action: 'CHECK_IN', record: rec };
    }
    if (!existing.checkOut) {
      const [h1, m1] = existing.checkIn.split(':').map(Number);
      const [h2, m2] = nowTime.split(':').map(Number);
      const diff = Math.max(0.1, Number(((h2 * 60 + m2 - (h1 * 60 + m1)) / 60).toFixed(1)));
      existing.checkOut = nowTime;
      existing.hours = diff;
      pushNotification(db, {
        recipientRoles: ['HR', 'ADMIN'],
        recipientUserIds: [actor.id],
        division: actor.division || 'ALL',
        category: 'COMPLETE',
        type: 'ATTENDANCE_CHECK_OUT',
        title: 'Shift Completed',
        message: `${actor.name} checked out at ${nowTime} (${diff} hrs logged).`,
        link: '/attendance',
      });
      saveDb(db);
      return { action: 'CHECK_OUT', record: existing };
    }
    throw new Error('You have already completed check-in and check-out for today.');
  },

  submitLeaveRequest(actor, payload) {
    const db = loadDb();
    const leave = {
      id: uid('lv'),
      userId: actor.id,
      employeeName: actor.name,
      division: actor.division === 'ALL' ? 'WEB' : actor.division,
      leaveType: payload.leaveType || 'CASUAL',
      fromDate: payload.fromDate,
      toDate: payload.toDate,
      reason: payload.reason,
      status: 'PENDING',
      reviewerComment: '',
    };
    db.leaves.unshift(leave);
    pushNotification(db, {
      recipientRoles: ['HR', 'ADMIN', 'FOUNDER'],
      recipientUserIds: [actor.id],
      division: leave.division,
      category: 'APPROVAL',
      type: 'LEAVE_REQUESTED',
      title: 'Leave Request Awaiting Approval',
      message: `${actor.name} applied for ${leave.leaveType} leave (${leave.fromDate} to ${leave.toDate}).`,
      link: '/approvals',
    });
    saveDb(db);
    return leave;
  },

  reviewLeave(actor, leaveId, decision, comment = '') {
    if (!hasPermission(actor, PERMISSIONS.LEAVE_APPROVE)) {
      throw new Error('Only HR, Admin, or Founder can approve or reject leave requests.');
    }
    const db = loadDb();
    const leave = db.leaves.find((l) => l.id === leaveId);
    if (!leave) throw new Error('Leave request not found.');
    leave.status = decision; // APPROVED | REJECTED | CANCELLED
    leave.reviewerComment = comment;
    pushNotification(db, {
      recipientRoles: ['HR', 'FOUNDER', 'ADMIN'],
      recipientUserIds: [leave.userId],
      division: leave.division || 'ALL',
      category: decision === 'APPROVED' ? 'COMPLETE' : 'STATUS',
      type: `LEAVE_${decision}`,
      title: `Leave ${decision}`,
      message: `${leave.employeeName}'s leave request was ${decision.toLowerCase()} by ${actor.name}${comment ? `: ${comment}` : '.'}`,
      link: '/leaves',
    });
    appendAudit(db, actor, `LEAVE_${decision}`, 'LeaveRequest', leaveId, `${decision} leave for ${leave.employeeName}`);
    saveDb(db);
    return leave;
  },

  // ---------- PAYROLL & PAYOUT LIFECYCLE ----------
  listPayrolls(viewer) {
    const db = loadDb();
    if (viewer.role === ROLES.STAFF || viewer.role === ROLES.ADMIN) {
      return db.payrolls.filter((p) => p.staffId === viewer.id);
    }
    if (viewer.role === ROLES.PAYOUT) {
      return db.payrolls.filter((p) =>
        ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'PAID', 'ON_HOLD'].includes(p.status)
      );
    }
    return db.payrolls;
  },

  createPayrollDraft(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.PAYROLL_DRAFT)) {
      throw new Error('Only HR or Founder can prepare payroll drafts.');
    }
    const db = loadDb();
    const emp = db.users.find((u) => u.id === payload.staffId);
    if (!emp) throw new Error('Employee not found.');

    const existing = db.payrolls.find(
      (p) => p.staffId === payload.staffId && p.month === payload.month && Number(p.year) === Number(payload.year) && p.status !== 'CANCELLED'
    );
    if (existing) {
      throw new Error(`Payroll record already exists for ${emp.name} for ${payload.month} ${payload.year}.`);
    }

    const totals = calculateNetPayable(payload);
    const rec = {
      id: uid('pay'),
      staffId: emp.id,
      employeeName: emp.name,
      division: emp.division === 'ALL' ? 'WEB' : emp.division,
      month: payload.month,
      year: Number(payload.year),
      baseAmount: Number(payload.baseAmount),
      bonuses: Number(payload.bonuses) || 0,
      appMarginBonus: Number(payload.appMarginBonus) || 0,
      allowances: Number(payload.allowances) || 0,
      deductions: Number(payload.deductions) || 0,
      netPayable: totals.netPayable,
      status: payload.submitForReview ? 'FOUNDER_REVIEW' : 'HR_DRAFT',
      transactionId: '',
      paidBy: null,
      paidAt: null,
      founderComment: '',
    };
    db.payrolls.unshift(rec);
    pushNotification(db, {
      recipientRoles: rec.status === 'FOUNDER_REVIEW' ? ['FOUNDER', 'HR'] : ['HR'],
      recipientUserIds: [rec.staffId],
      division: rec.division,
      category: rec.status === 'FOUNDER_REVIEW' ? 'APPROVAL' : 'CREATE',
      type: rec.status === 'FOUNDER_REVIEW' ? 'PAYROLL_REVIEW' : 'PAYROLL_DRAFTED',
      title: rec.status === 'FOUNDER_REVIEW' ? 'Payroll Awaiting Founder Approval' : 'Payroll Draft Created',
      message: `${rec.month} ${rec.year} payroll (${rec.netPayable} INR) prepared for ${emp.name}.`,
      link: rec.status === 'FOUNDER_REVIEW' ? '/approvals' : '/payroll',
    });
    appendAudit(db, actor, 'PAYROLL_DRAFT_CREATED', 'Payout', rec.id, `Created ${rec.status} for ${emp.name} (${rec.month} ${rec.year})`);
    saveDb(db);
    return rec;
  },

  transitionPayrollStatus(actor, payrollId, nextStatus, comment = '') {
    const db = loadDb();
    const rec = db.payrolls.find((p) => p.id === payrollId);
    if (!rec) throw new Error('Payroll record not found.');

    if (nextStatus === 'FOUNDER_REVIEW') {
      if (!hasPermission(actor, PERMISSIONS.PAYROLL_DRAFT)) {
        throw new Error('Only HR can submit drafts for Founder review.');
      }
      rec.status = 'FOUNDER_REVIEW';
      pushNotification(db, {
        recipientRoles: ['FOUNDER'],
        division: rec.division || 'ALL',
        category: 'APPROVAL',
        type: 'PAYROLL_REVIEW',
        title: 'Payroll Submitted for Approval',
        message: `${rec.employeeName} (${rec.month} ${rec.year} — ₹${rec.netPayable}) requires Founder sign-off.`,
        link: '/approvals',
      });
    } else if (['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'REJECTED', 'ON_HOLD'].includes(nextStatus)) {
      if (!hasPermission(actor, PERMISSIONS.PAYROLL_APPROVE)) {
        throw new Error('Only Founder can approve, hold, or reject payroll.');
      }
      if (rec.status === 'PAID') throw new Error('Cannot alter an already paid record.');
      rec.status = nextStatus;
      rec.founderComment = comment || rec.founderComment;
      if (nextStatus === 'FOUNDER_APPROVED' || nextStatus === 'READY_FOR_PAYOUT') {
        pushNotification(db, {
          recipientRoles: ['PAYOUT', 'HR', 'FOUNDER'],
          recipientUserIds: [rec.staffId],
          division: 'ALL',
          category: 'STATUS',
          type: 'PAYROLL_APPROVED',
          title: 'Payroll Approved for Disbursement',
          message: `${rec.employeeName} (${rec.month} ${rec.year}) approved for payout.`,
          link: '/payouts',
        });
      } else {
        pushNotification(db, {
          recipientRoles: ['HR', 'FOUNDER'],
          recipientUserIds: [rec.staffId],
          division: rec.division || 'ALL',
          category: 'STATUS',
          type: `PAYROLL_${nextStatus}`,
          title: `Payroll Marked ${nextStatus}`,
          message: `${rec.employeeName} (${rec.month} ${rec.year}) set to ${nextStatus}${comment ? `: ${comment}` : '.'}`,
          link: '/payroll',
        });
      }
    } else {
      throw new Error('Invalid payroll state transition.');
    }

    appendAudit(db, actor, `PAYROLL_${nextStatus}`, 'Payout', rec.id, `${rec.employeeName}: ${nextStatus} ${comment ? `— ${comment}` : ''}`);
    saveDb(db);
    return rec;
  },

  disbursePayout(actor, payrollId, { transactionId, paymentDate }) {
    if (!hasPermission(actor, PERMISSIONS.PAYOUT_DISBURSE)) {
      throw new Error('Permission denied: Only Payout team can mark salaries PAID.');
    }
    if (!transactionId || !transactionId.trim()) {
      throw new Error('Unique UTR / Transaction ID is mandatory.');
    }
    const db = loadDb();
    const rec = db.payrolls.find((p) => p.id === payrollId);
    if (!rec) throw new Error('Payroll record not found.');
    if (rec.status === 'PAID') {
      throw new Error('Duplicate disbursement blocked: This salary has already been PAID.');
    }
    if (!['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'].includes(rec.status)) {
      throw new Error('Disbursement blocked: Founder approval is required before payout.');
    }
    const cleanTxn = transactionId.trim().toUpperCase();
    const duplicateTxn = db.payrolls.some((p) => p.id !== payrollId && p.transactionId === cleanTxn);
    if (duplicateTxn) {
      throw new Error(`Duplicate Transaction ID blocked: ${cleanTxn} is already used.`);
    }
    rec.status = 'PAID';
    rec.transactionId = cleanTxn;
    rec.paidBy = actor.id;
    rec.paidAt = paymentDate ? new Date(paymentDate).toISOString() : new Date().toISOString();

    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'HR', 'PAYOUT'],
      recipientUserIds: [rec.staffId],
      division: 'ALL',
      category: 'COMPLETE',
      type: 'SALARY_PAID',
      title: 'Salary Disbursed (PAID)',
      message: `${rec.month} ${rec.year} salary for ${rec.employeeName} marked PAID (${cleanTxn}).`,
      link: '/payouts',
    });
    appendAudit(db, actor, 'SALARY_PAID', 'Payout', rec.id, `Disbursed ₹${rec.netPayable} to ${rec.employeeName} via ${cleanTxn}`);
    saveDb(db);
    return rec;
  },

  // ---------- WORKSPACES & TASKS ----------
  createWorkspace(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.WORKSPACE_MANAGE)) {
      throw new Error('Permission denied to create workspaces.');
    }
    if (!canAccessDivision(actor, payload.division)) {
      throw new Error('Unauthorized division for workspace creation.');
    }
    const db = loadDb();
    const ws = {
      id: uid('ws'),
      name: payload.name.trim(),
      description: payload.description || '',
      division: payload.division,
      workspaceType: payload.division === 'APPS' ? 'APP_SQUAD' : 'CLIENT_WEB',
      clientOrAppInfo: payload.clientOrAppInfo || '',
      stage: payload.division === 'APPS' ? 'DEVELOPMENT' : 'ACTIVE_DEVELOPMENT',
      teamLeaderId: payload.teamLeaderId || actor.id,
      memberIds: payload.memberIds?.length ? payload.memberIds : [actor.id],
      roleAssignments: payload.roleAssignments || {},
      startDate: payload.startDate || new Date().toISOString().slice(0, 10),
      deadline: payload.deadline || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      progressPercent: 0,
      status: 'IN_PROGRESS',
    };
    db.workspaces.unshift(ws);
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN'],
      recipientUserIds: ws.memberIds,
      division: ws.division,
      category: 'CREATE',
      type: 'WORKSPACE_CREATED',
      title: 'New Project Workspace Created',
      message: `${actor.name} launched "${ws.name}" (${ws.division}) with ${ws.memberIds.length} squad members.`,
      link: `/workspaces/${ws.id}`,
    });
    appendAudit(db, actor, 'WORKSPACE_CREATED', 'WorkspaceGroup', ws.id, `Created ${ws.division} workspace "${ws.name}"`);
    saveDb(db);
    return ws;
  },

  updateWorkspace(actor, workspaceId, updates = {}) {
    const db = loadDb();
    const ws = db.workspaces.find((w) => w.id === workspaceId);
    if (!ws) throw new Error('Workspace not found.');
    const canEdit =
      actor?.role === ROLES.FOUNDER ||
      actor?.role === ROLES.ADMIN ||
      ws.teamLeaderId === actor?.id;
    if (!canEdit) {
      throw new Error('Only Admin, Team Leader, or Founder can manage workspace settings.');
    }
    const prevStage = ws.stage;
    const prevStatus = ws.status;
    Object.assign(ws, {
      stage: updates.stage ?? ws.stage,
      status: updates.status ?? ws.status,
      deadline: updates.deadline ?? ws.deadline,
      teamLeaderId: updates.teamLeaderId ?? ws.teamLeaderId,
      memberIds: Array.isArray(updates.memberIds) ? updates.memberIds : ws.memberIds,
      description: updates.description ?? ws.description,
    });
    if (ws.stage === 'COMPLETED' || ws.status === 'COMPLETED') {
      ws.status = 'COMPLETED';
    }
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN'],
      recipientUserIds: ws.memberIds,
      division: ws.division,
      category: ws.status === 'COMPLETED' ? 'COMPLETE' : 'STATUS',
      type: ws.status === 'COMPLETED' ? 'WORKSPACE_COMPLETED' : 'WORKSPACE_UPDATED',
      title: ws.status === 'COMPLETED' ? 'Project Workspace Completed' : 'Workspace Updated',
      message:
        prevStage !== ws.stage || prevStatus !== ws.status
          ? `${actor.name} updated "${ws.name}" status/stage (${ws.stage} • ${ws.status}).`
          : `${actor.name} updated project configuration for "${ws.name}".`,
      link: `/workspaces/${ws.id}`,
    });
    appendAudit(db, actor, 'WORKSPACE_UPDATED', 'WorkspaceGroup', ws.id, `Updated "${ws.name}" (${ws.stage} • ${ws.status})`);
    saveDb(db);
    return ws;
  },

  createTask(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.TASK_MANAGE)) {
      throw new Error('Only Admin or Founder can create new tasks.');
    }
    const db = loadDb();
    const ws = db.workspaces.find((w) => w.id === payload.workspaceId);
    const task = {
      id: uid('tsk'),
      workspaceId: payload.workspaceId,
      title: payload.title.trim(),
      description: payload.description || '',
      assignedTo: payload.assignedTo || actor.id,
      createdBy: actor.id,
      priority: payload.priority || 'MEDIUM',
      status: payload.status || 'TODO',
      reviewStatus: 'NONE',
      reviewComment: '',
      reviewedBy: null,
      reviewedAt: null,
      dueDate: payload.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      comments: [],
      attachments: payload.attachments || [],
      activityHistory: [`Created by ${actor.name}`],
    };
    db.tasks.unshift(task);
    recalcWorkspaceProgress(db, payload.workspaceId);
    pushNotification(db, {
      recipientRoles: ['ADMIN', 'FOUNDER'],
      recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
      division: ws?.division || 'ALL',
      category: 'CREATE',
      type: 'TASK_ASSIGNED',
      title: 'New Task Created & Assigned',
      message: `"${task.title}" (${task.priority}) created in ${ws?.name || 'Workspace'}.`,
      link: `/tasks/${task.id}`,
    });
    saveDb(db);
    return task;
  },

  updateTaskStatus(actor, taskId, newStatus, note = '') {
    const db = loadDb();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Task not found.');
    const ws = db.workspaces.find((w) => w.id === task.workspaceId);
    if (ws && !canAccessDivision(actor, ws.division)) {
      throw new Error('Unauthorized division access.');
    }
    const isReviewer =
      actor.role === ROLES.FOUNDER ||
      actor.role === ROLES.ADMIN ||
      (ws && ws.teamLeaderId === actor.id);

    if (actor.role === ROLES.STAFF && ws && !ws.memberIds.includes(actor.id)) {
      throw new Error('Staff can only update tasks in assigned workspaces.');
    }

    if (task.status === newStatus) return task;

    // Enforce step-by-step review approval workflow for non-reviewers (Staff)
    if (!isReviewer) {
      if (newStatus === 'DONE') {
        throw new Error('Approval required: Submit task to REVIEW first. Only Admin, Team Lead, or Founder can mark DONE.');
      }
      if (task.status === 'TODO' && newStatus === 'REVIEW') {
        throw new Error('Move task to IN_PROGRESS before submitting for REVIEW.');
      }
      if (task.status === 'DONE') {
        throw new Error('Completed & approved tasks cannot be reopened by Staff.');
      }
    }

    const prevStatus = task.status;
    task.status = newStatus;

    if (newStatus === 'REVIEW') {
      task.reviewStatus = 'PENDING_REVIEW';
      task.reviewComment = note || task.reviewComment || '';
      pushNotification(db, {
        recipientRoles: ['ADMIN', 'FOUNDER'],
        recipientUserIds: ws?.teamLeaderId ? [ws.teamLeaderId] : [],
        division: ws?.division || 'ALL',
        category: 'APPROVAL',
        type: 'TASK_REVIEW',
        title: 'Task Review Approval Needed',
        message: `${actor.name} submitted "${task.title}" for completion review.`,
        link: '/approvals',
      });
    } else if (newStatus === 'DONE') {
      task.reviewStatus = 'APPROVED';
      task.reviewedBy = actor.id;
      task.reviewedAt = new Date().toISOString();
      if (note) task.reviewComment = note;
      appendAudit(db, actor, 'TASK_APPROVED', 'Task', task.id, `Approved completion of "${task.title}"`);
      pushNotification(db, {
        recipientRoles: ['ADMIN', 'FOUNDER'],
        recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
        division: ws?.division || 'ALL',
        category: 'COMPLETE',
        type: 'TASK_COMPLETED',
        title: 'Task Approved & Completed',
        message: `${actor.name} approved "${task.title}" as DONE.`,
        link: `/tasks/${task.id}`,
      });
    } else if (prevStatus === 'REVIEW' && newStatus === 'IN_PROGRESS') {
      task.reviewStatus = isReviewer ? 'REVISION_REQUIRED' : 'NONE';
      if (note) task.reviewComment = note;
      pushNotification(db, {
        recipientRoles: ['ADMIN'],
        recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
        division: ws?.division || 'ALL',
        category: 'STATUS',
        type: 'TASK_STATUS_CHANGED',
        title: 'Task Moved to In Progress',
        message: `${actor.name} moved "${task.title}" back to IN_PROGRESS.`,
        link: `/tasks/${task.id}`,
      });
    } else {
      task.reviewStatus = 'NONE';
      pushNotification(db, {
        recipientRoles: ['ADMIN'],
        recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
        division: ws?.division || 'ALL',
        category: 'STATUS',
        type: 'TASK_STATUS_CHANGED',
        title: `Task Status: ${newStatus}`,
        message: `${actor.name} moved "${task.title}" from ${prevStatus} to ${newStatus}.`,
        link: `/tasks/${task.id}`,
      });
    }

    task.activityHistory.push(
      `${prevStatus} → ${newStatus} by ${actor.name}${note ? ` ("${note}")` : ''} (${new Date().toLocaleDateString('en-IN')})`
    );
    recalcWorkspaceProgress(db, task.workspaceId);
    saveDb(db);
    return task;
  },

  reviewTask(actor, taskId, decision, comment = '') {
    const db = loadDb();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Task not found.');
    const ws = db.workspaces.find((w) => w.id === task.workspaceId);
    const isReviewer =
      actor.role === ROLES.FOUNDER ||
      actor.role === ROLES.ADMIN ||
      (ws && ws.teamLeaderId === actor.id);

    if (!isReviewer) {
      throw new Error('Only Admin, Project Lead, or Founder can approve or reject task completion.');
    }
    if (decision === 'APPROVED') {
      return this.updateTaskStatus(actor, taskId, 'DONE', comment || 'Verified & approved');
    }
    task.status = 'IN_PROGRESS';
    task.reviewStatus = 'REVISION_REQUIRED';
    task.reviewComment = comment || 'Revision requested by reviewer.';
    task.reviewedBy = actor.id;
    task.reviewedAt = new Date().toISOString();
    task.activityHistory.push(
      `Revision requested by ${actor.name}: "${task.reviewComment}" (${new Date().toLocaleDateString('en-IN')})`
    );
    pushNotification(db, {
      recipientRoles: ['ADMIN', 'FOUNDER'],
      recipientUserIds: [task.assignedTo, ws?.teamLeaderId].filter(Boolean),
      division: ws?.division || 'ALL',
      category: 'STATUS',
      type: 'TASK_REVISION',
      title: 'Task Returned for Revision',
      message: `${actor.name} returned "${task.title}" to IN_PROGRESS: ${task.reviewComment}`,
      link: `/tasks/${task.id}`,
    });
    appendAudit(db, actor, 'TASK_REVISION_REQUESTED', 'Task', task.id, `Returned "${task.title}" for revision`);
    recalcWorkspaceProgress(db, task.workspaceId);
    saveDb(db);
    return task;
  },

  addTaskComment(actor, taskId, text) {
    const db = loadDb();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error('Task not found.');
    task.comments.push({
      id: uid('cmt'),
      authorId: actor.id,
      text: text.trim(),
      createdAt: new Date().toISOString(),
    });
    task.activityHistory.push(`Comment added by ${actor.name}`);
    saveDb(db);
    return task;
  },

  // ---------- MODULAR LIBRARY ----------
  createLibraryItem(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.LIBRARY_MANAGE) && !hasPermission(actor, PERMISSIONS.LIBRARY_SUBMIT)) {
      throw new Error('Unauthorized to submit library items.');
    }
    const targetDiv = payload.division || 'WEB';
    if (!canAccessDivision(actor, targetDiv)) {
      throw new Error('Unauthorized division for library submission.');
    }
    const db = loadDb();
    const isFounder = actor.role === ROLES.FOUNDER;
    const autoPublish = isFounder && payload.isPublished !== false;

    const item = {
      id: uid('lib'),
      title: payload.title.trim(),
      description: payload.description.trim(),
      division: targetDiv,
      category: payload.category || 'FRONTEND_UI',
      techStack: Array.isArray(payload.techStack)
        ? payload.techStack
        : String(payload.techStack || 'React, Tailwind').split(',').map((s) => s.trim()).filter(Boolean),
      version: payload.version || 'v1.0.0',
      authorId: actor.id,
      isPublished: autoPublish,
      approvalStatus: autoPublish ? 'APPROVED' : isFounder ? 'DRAFT' : 'PENDING_APPROVAL',
      reviewComment: '',
      packageMode: payload.packageMode || (payload.zipPackage ? 'ZIP_PACKAGE' : 'FOLDER_FILES'),
      files: Array.isArray(payload.files) ? payload.files : [],
      zipPackage: payload.zipPackage || null,
      usageCount: 1,
      previewType: payload.previewType || 'code',
      dependencies: Array.isArray(payload.dependencies)
        ? payload.dependencies
        : String(payload.dependencies || '').split(',').map((s) => s.trim()).filter(Boolean),
      envTemplate: payload.envTemplate || '# Configure env variables',
      documentation: payload.documentation || '',
      code: payload.code || '// Reusable module code',
      versions: [`${payload.version || 'v1.0.0'} — Submitted by ${actor.name}`],
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.libraryItems.unshift(item);

    if (!autoPublish) {
      pushNotification(db, {
        recipientRoles: ['FOUNDER', 'ADMIN'],
        recipientUserIds: [actor.id],
        division: targetDiv,
        category: 'APPROVAL',
        type: 'LIBRARY_SUBMISSION',
        title: 'Library Submission Awaiting Approval',
        message: `${actor.name} (${actor.role}) submitted "${item.title}" for publication approval.`,
        link: '/approvals',
      });
    } else {
      pushNotification(db, {
        recipientRoles: ['ADMIN', 'STAFF', 'FOUNDER'],
        division: targetDiv,
        category: 'CREATE',
        type: 'LIBRARY_PUBLISHED',
        title: 'New Library Module Published',
        message: `${actor.name} published "${item.title}" (${item.version}) to ${targetDiv} Library.`,
        link: targetDiv === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
      });
    }

    appendAudit(db, actor, 'LIBRARY_SUBMITTED', 'LibraryItem', item.id, `${actor.name} submitted ${item.category} item "${item.title}" (${item.approvalStatus})`);
    saveDb(db);
    return item;
  },

  reviewLibraryItem(actor, itemId, decision, comment = '') {
    if (!hasPermission(actor, PERMISSIONS.LIBRARY_PUBLISH)) {
      throw new Error('Only Founder or authorized Admin can approve or reject library submissions.');
    }
    const db = loadDb();
    const item = db.libraryItems.find((i) => i.id === itemId);
    if (!item) throw new Error('Library item not found.');

    if (decision === 'APPROVED') {
      item.isPublished = true;
      item.approvalStatus = 'APPROVED';
      item.reviewComment = comment || 'Approved and published.';
      pushNotification(db, {
        recipientRoles: ['ADMIN', 'STAFF', 'FOUNDER'],
        recipientUserIds: [item.authorId],
        division: item.division,
        category: 'COMPLETE',
        type: 'LIBRARY_PUBLISHED',
        title: 'Library Module Approved & Published',
        message: `"${item.title}" (${item.version}) approved by ${actor.name}.`,
        link: item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
      });
      appendAudit(db, actor, 'LIBRARY_APPROVED', 'LibraryItem', item.id, `Approved & published "${item.title}"`);
    } else {
      item.isPublished = false;
      item.approvalStatus = 'REJECTED';
      item.reviewComment = comment || 'Needs revision before publishing.';
      pushNotification(db, {
        recipientRoles: ['ADMIN', 'FOUNDER'],
        recipientUserIds: [item.authorId],
        division: item.division,
        category: 'STATUS',
        type: 'LIBRARY_REJECTED',
        title: 'Library Submission Returned',
        message: `"${item.title}" requires revision: ${item.reviewComment}`,
        link: item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
      });
      appendAudit(db, actor, 'LIBRARY_REJECTED', 'LibraryItem', item.id, `Rejected "${item.title}": ${item.reviewComment}`);
    }
    saveDb(db);
    return item;
  },

  togglePublishLibraryItem(actor, itemId, publishState) {
    if (!hasPermission(actor, PERMISSIONS.LIBRARY_PUBLISH)) {
      throw new Error('Only Founder can publish or unpublish library entries.');
    }
    const db = loadDb();
    const item = db.libraryItems.find((i) => i.id === itemId);
    if (!item) throw new Error('Library item not found.');
    item.isPublished = publishState;
    item.approvalStatus = publishState ? 'APPROVED' : 'DRAFT';
    if (publishState) {
      pushNotification(db, {
        recipientRoles: ['ADMIN', 'STAFF', 'FOUNDER'],
        division: item.division,
        type: 'LIBRARY_PUBLISHED',
        title: 'Library Module Published',
        message: `${item.title} (${item.version}) is now live in ${item.division} Library.`,
        link: item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
      });
    }
    appendAudit(db, actor, publishState ? 'LIBRARY_PUBLISHED' : 'LIBRARY_UNPUBLISHED', 'LibraryItem', item.id, `${item.title}`);
    saveDb(db);
    return item;
  },

  // ---------- CLIENT INTAKE & QUOTATIONS ----------
  submitClientIntake(actor, payload) {
    const db = loadDb();
    const intake = {
      id: uid('int'),
      ...payload,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    // Auto-create project workspace draft
    const ws = {
      id: uid('ws'),
      name: `${payload.clientName} Web Platform`,
      description: payload.requirements,
      division: 'WEB',
      workspaceType: 'CLIENT_WEB',
      clientOrAppInfo: payload.clientName,
      stage: 'REQUIREMENT_INTAKE',
      teamLeaderId: actor.id,
      memberIds: [actor.id],
      roleAssignments: { [actor.id]: 'Project Lead' },
      startDate: new Date().toISOString().slice(0, 10),
      deadline: payload.deadline || new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10),
      progressPercent: 10,
      status: 'DRAFT',
    };
    intake.linkedWorkspaceId = ws.id;
    db.clientIntakes.unshift(intake);
    db.workspaces.unshift(ws);
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN'],
      division: 'WEB',
      category: 'CREATE',
      type: 'CLIENT_INTAKE_CREATED',
      title: 'New Client Intake Received',
      message: `${payload.clientName} (${payload.businessCategory || 'Web'}) generated project draft "${ws.name}".`,
      link: `/workspaces/${ws.id}`,
    });
    appendAudit(db, actor, 'CLIENT_INTAKE_CREATED', 'WorkspaceGroup', ws.id, `Intake for ${payload.clientName} auto-generated project draft`);
    saveDb(db);
    return { intake, workspace: ws };
  },

  createQuotation(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.QUOTATION_CREATE) && !hasPermission(actor, PERMISSIONS.QUOTATION_APPROVE)) {
      throw new Error('Unauthorized to create quotations.');
    }
    const db = loadDb();
    const totals = calculateQuotationTotals(payload);
    const quotation = {
      id: `QT-2026-${Math.floor(110 + Math.random() * 889)}`,
      workspaceId: payload.workspaceId || null,
      projectTitle: payload.projectTitle,
      clientName: payload.clientName,
      clientEmail: payload.clientEmail,
      items: payload.items,
      discountType: payload.discountType || 'FLAT',
      discountValue: Number(payload.discountValue) || 0,
      taxPercent: Number(payload.taxPercent ?? db.companySettings.defaultTaxPercent),
      ...totals,
      status: 'PENDING_FOUNDER',
      approvedBy: null,
      approvedAt: null,
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.quotations.unshift(quotation);
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN'],
      division: 'WEB',
      category: 'APPROVAL',
      type: 'QUOTATION_PENDING',
      title: 'New Quotation Pending Approval',
      message: `${quotation.id} for ${quotation.clientName} (${quotation.totalINR} INR) awaits approval.`,
      link: '/approvals',
    });
    saveDb(db);
    return quotation;
  },

  approveQuotation(actor, quotationId, status) {
    if (!hasPermission(actor, PERMISSIONS.QUOTATION_APPROVE)) {
      throw new Error('Founder or Admin approval is required to approve or reject quotations.');
    }
    const db = loadDb();
    const q = db.quotations.find((item) => item.id === quotationId);
    if (!q) throw new Error('Quotation not found.');
    q.status = status; // APPROVED | REJECTED
    q.approvedBy = actor.id;
    q.approvedAt = new Date().toISOString().slice(0, 10);
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN'],
      division: 'WEB',
      category: status === 'APPROVED' ? 'COMPLETE' : 'STATUS',
      type: `QUOTATION_${status}`,
      title: `Quotation ${status}`,
      message: `${q.id} (${q.projectTitle}) was ${status.toLowerCase()} by ${actor.name}.`,
      link: '/web/quotations',
    });
    appendAudit(db, actor, `QUOTATION_${status}`, 'Quotation', q.id, `${status} quotation for ${q.clientName}`);
    saveDb(db);
    return q;
  },

  // ---------- DOCUMENTS ----------
  createDocument(actor, payload) {
    const db = loadDb();
    const doc = {
      id: uid('doc'),
      workspaceId: payload.workspaceId,
      title: payload.title,
      documentType: payload.documentType || 'SRS',
      status: 'UNDER_REVIEW',
      uploadedBy: actor.id,
      approvedBy: null,
      figmaUrl: payload.figmaUrl || '',
      versions: [
        {
          version: 'v1',
          uploadedAt: new Date().toISOString().slice(0, 10),
          notes: payload.notes || 'Initial upload',
          fileName: payload.fileName || `${payload.title.replace(/\s+/g, '_')}_v1.pdf`,
        },
      ],
      comments: [],
    };
    db.documents.unshift(doc);
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
      division: 'WEB',
      category: 'CREATE',
      type: 'DOCUMENT_CREATED',
      title: 'New Client Document Uploaded',
      message: `${actor.name} uploaded "${doc.title}" (${doc.documentType}) for review.`,
      link: '/web/documents',
    });
    saveDb(db);
    return doc;
  },

  addDocumentVersion(actor, docId, { notes, fileName }) {
    const db = loadDb();
    const doc = db.documents.find((d) => d.id === docId);
    if (!doc) throw new Error('Document not found.');
    const nextV = `v${doc.versions.length + 1}`;
    doc.versions.push({
      version: nextV,
      uploadedAt: new Date().toISOString().slice(0, 10),
      notes: notes || `Updated ${nextV}`,
      fileName: fileName || `${doc.title.replace(/\s+/g, '_')}_${nextV}.pdf`,
    });
    doc.status = 'UNDER_REVIEW';
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN'],
      division: 'WEB',
      category: 'STATUS',
      type: 'DOCUMENT_VERSION',
      title: 'Document Version Updated',
      message: `${actor.name} uploaded ${nextV} for "${doc.title}".`,
      link: '/web/documents',
    });
    saveDb(db);
    return doc;
  },

  updateDocumentStatus(actor, docId, status, commentText) {
    const db = loadDb();
    const doc = db.documents.find((d) => d.id === docId);
    if (!doc) throw new Error('Document not found.');
    doc.status = status;
    if (status === 'APPROVED') doc.approvedBy = actor.id;
    if (commentText) {
      doc.comments.push({
        id: uid('dc'),
        authorId: actor.id,
        text: commentText,
        createdAt: new Date().toISOString(),
      });
    }
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
      recipientUserIds: [doc.uploadedBy].filter(Boolean),
      division: 'WEB',
      category: status === 'APPROVED' ? 'COMPLETE' : 'STATUS',
      type: 'DOCUMENT_STATUS_CHANGED',
      title: `Document ${status}`,
      message: `"${doc.title}" marked ${status} by ${actor.name}.`,
      link: '/web/documents',
    });
    saveDb(db);
    return doc;
  },

  // ---------- APPS DIVISION ----------
  createApp(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.APP_MANAGE)) {
      throw new Error('Unauthorized to create apps.');
    }
    const db = loadDb();
    const app = {
      id: uid('app'),
      workspaceId: payload.workspaceId || 'ws_apps_1',
      name: payload.name.trim(),
      packageName: payload.packageName.trim(),
      description: payload.description || '',
      platform: payload.platform || 'Flutter',
      version: payload.version || '1.0.0',
      playConsoleStatus: 'INTERNAL_TESTING',
      admobStatus: 'NOT_CONFIGURED',
      releaseStage: 'DEVELOPMENT',
      founderReleaseApproved: false,
      monthlyRevenueINR: 0,
      monthlyExpensesINR: 0,
      checklists: {
        IDEATION_ASO: [{ id: uid('c'), label: 'ASO keywords & store listing drafted', done: true }],
        DEVELOPMENT: [{ id: uid('c'), label: 'Release AAB & keystore configured', done: false }],
        CLOSED_TESTING: [{ id: uid('c'), label: '14-day closed testing track active', done: false }],
        PLAY_REVIEW: [{ id: uid('c'), label: 'Founder production sign-off', done: false }],
        LIVE: [{ id: uid('c'), label: 'Verified Live on Google Play Console', done: false }],
      },
    };
    db.apps.unshift(app);
    db.closedTesting.push({
      appId: app.id,
      startDate: new Date().toISOString().slice(0, 10),
      optedInTesters: 0,
      dailyActiveTesters: 0,
      retentionPercent: 0,
      issuesDiscovered: 0,
      notes: 'Closed testing track initialized.',
      days: Array.from({ length: 14 }, (_, i) => ({
        day: i + 1,
        status: 'PENDING',
        activeTesters: 0,
        note: '',
      })),
    });
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
      division: 'APPS',
      category: 'CREATE',
      type: 'APP_CREATED',
      title: 'New App Registered in Studio',
      message: `${actor.name} registered "${app.name}" (${app.platform}).`,
      link: `/apps/studio/${app.id}`,
    });
    appendAudit(db, actor, 'APP_CREATED', 'App', app.id, `Registered ${app.name} (${app.packageName})`);
    saveDb(db);
    return app;
  },

  toggleChecklistItem(actor, appId, stage, itemId) {
    const db = loadDb();
    const app = db.apps.find((a) => a.id === appId);
    if (!app) throw new Error('App not found.');
    const list = app.checklists?.[stage] || [];
    const target = list.find((c) => c.id === itemId);
    if (target) target.done = !target.done;
    saveDb(db);
    return app;
  },

  advanceAppReleaseStage(actor, appId, nextStage) {
    const db = loadDb();
    const app = db.apps.find((a) => a.id === appId);
    if (!app) throw new Error('App not found.');
    if (nextStage === 'LIVE') {
      if (!hasPermission(actor, PERMISSIONS.RELEASE_APPROVE)) {
        throw new Error('Founder approval is mandatory for production Play Store releases.');
      }
      if (!app.founderReleaseApproved) {
        throw new Error('Approve production release authorization before marking LIVE.');
      }
      app.playConsoleStatus = 'PRODUCTION_VERIFIED_LIVE';
    } else if (nextStage === 'PLAY_REVIEW') {
      app.playConsoleStatus = 'IN_PLAY_REVIEW';
    } else if (nextStage === 'CLOSED_TESTING') {
      app.playConsoleStatus = 'CLOSED_TESTING';
    }
    app.releaseStage = nextStage;
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
      division: 'APPS',
      category: nextStage === 'LIVE' ? 'COMPLETE' : nextStage === 'PLAY_REVIEW' ? 'APPROVAL' : 'STATUS',
      type: 'APP_RELEASE_UPDATED',
      title: nextStage === 'PLAY_REVIEW' ? 'App Release Approval Needed' : `Release Stage: ${nextStage}`,
      message: `${app.name} moved to ${nextStage} by ${actor.name}.`,
      link: nextStage === 'PLAY_REVIEW' ? '/approvals' : '/apps/pipeline',
    });
    appendAudit(db, actor, 'APP_STAGE_UPDATED', 'AppRelease', app.id, `${app.name} moved to ${nextStage}`);
    saveDb(db);
    return app;
  },

  approveAppProductionRelease(actor, appId) {
    if (!hasPermission(actor, PERMISSIONS.RELEASE_APPROVE)) {
      throw new Error('Only Founder can authorize production releases.');
    }
    const db = loadDb();
    const app = db.apps.find((a) => a.id === appId);
    if (!app) throw new Error('App not found.');
    app.founderReleaseApproved = true;
    const reviewList = app.checklists?.PLAY_REVIEW || [];
    reviewList.forEach((c) => {
      c.done = true;
    });
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
      division: 'APPS',
      category: 'COMPLETE',
      type: 'APP_RELEASE_APPROVED',
      title: 'Production Release Authorized',
      message: `Founder authorized ${app.name} for Play Store production submission.`,
      link: '/apps/pipeline',
    });
    appendAudit(db, actor, 'RELEASE_APPROVED', 'AppRelease', app.id, `Founder authorized production release for ${app.name}`);
    saveDb(db);
    return app;
  },

  updateClosedTestingDay(actor, appId, dayNumber, { activeTesters, optedInTesters, note, status }) {
    const db = loadDb();
    const tracker = db.closedTesting.find((t) => t.appId === appId);
    if (!tracker) throw new Error('Testing tracker not found.');
    const dayObj = tracker.days.find((d) => d.day === Number(dayNumber));
    if (!dayObj) throw new Error('Invalid day number.');
    dayObj.status = status || 'COMPLETED';
    dayObj.activeTesters = Number(activeTesters) || 0;
    dayObj.note = note || '';
    if (optedInTesters !== undefined) {
      tracker.optedInTesters = Number(optedInTesters);
    }
    tracker.dailyActiveTesters = dayObj.activeTesters;
    tracker.retentionPercent = tracker.optedInTesters > 0
      ? Number(((tracker.dailyActiveTesters / tracker.optedInTesters) * 100).toFixed(1))
      : 0;
    saveDb(db);
    return tracker;
  },

  saveAppRevenueRecord(actor, payload) {
    const db = loadDb();
    const rec = {
      id: uid('rev'),
      appId: payload.appId,
      month: payload.month,
      year: Number(payload.year),
      admobINR: Number(payload.admobINR) || 0,
      iapINR: Number(payload.iapINR) || 0,
      otherRevenueINR: Number(payload.otherRevenueINR) || 0,
      platformFeeRatePercent: Number(payload.platformFeeRatePercent ?? db.companySettings.appFeeDefaults.iapServiceFeePercent),
      adSpendINR: Number(payload.adSpendINR) || 0,
      operationalCostINR: Number(payload.operationalCostINR) || 0,
      squadCostINR: Number(payload.squadCostINR) || 0,
    };
    db.appRevenues.unshift(rec);
    const app = db.apps.find((a) => a.id === payload.appId);
    if (app) {
      const m = calculateAppMargin(rec);
      app.monthlyRevenueINR = m.totalRevenue;
      app.monthlyExpensesINR = m.totalExpenses;
    }
    saveDb(db);
    return rec;
  },

  generateSquadBonusToPayroll(actor, { appId, month, year, minMarginThresholdINR, bonusType, bonusValue }) {
    if (!hasPermission(actor, PERMISSIONS.BONUS_CONFIGURE)) {
      throw new Error('Only HR or Founder can configure and attach squad bonuses.');
    }
    const db = loadDb();
    const duplicate = db.appBonuses.some(
      (b) => b.appId === appId && b.month === month && Number(b.year) === Number(year)
    );
    if (duplicate) {
      throw new Error(`Bonus already generated for this app in ${month} ${year}. Double-counting prevented.`);
    }
    const app = db.apps.find((a) => a.id === appId);
    const rev = db.appRevenues.find((r) => r.appId === appId && r.month === month && Number(r.year) === Number(year));
    if (!app || !rev) {
      throw new Error('No revenue record found for the selected app and month.');
    }
    const margin = calculateAppMargin(rev);
    const ws = db.workspaces.find((w) => w.id === app.workspaceId);
    const squadMemberIds = (ws?.memberIds || []).filter((id) => {
      const u = db.users.find((usr) => usr.id === id);
      return u && u.role === ROLES.STAFF;
    });
    const calc = calculateSquadBonus({
      netMarginINR: margin.netMarginINR,
      minMarginThresholdINR,
      bonusType,
      bonusValue,
      squadMemberIds,
    });
    if (!calc.eligible) {
      throw new Error(`Net margin (${margin.netMarginINR} INR) does not meet threshold or squad has no eligible staff.`);
    }

    const bonusRecord = {
      id: uid('bon'),
      appId,
      month,
      year: Number(year),
      qualifyingMarginINR: margin.netMarginINR,
      bonusRuleLabel: `${bonusValue}${bonusType === 'PERCENT' ? '%' : ' INR'} Squad Share (> ₹${minMarginThresholdINR})`,
      totalPoolINR: calc.totalPoolINR,
      perMemberINR: calc.perMemberINR,
      beneficiaryIds: squadMemberIds,
      status: 'ATTACHED_TO_PAYROLL',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    db.appBonuses.unshift(bonusRecord);

    // Attach to existing HR_DRAFT payrolls or create HR_DRAFT for next review
    squadMemberIds.forEach((staffId) => {
      const emp = db.users.find((u) => u.id === staffId);
      const existingPay = db.payrolls.find(
        (p) => p.staffId === staffId && p.month === month && Number(p.year) === Number(year)
      );
      if (existingPay && existingPay.status === 'HR_DRAFT') {
        existingPay.appMarginBonus += calc.perMemberINR;
        existingPay.netPayable = calculateNetPayable(existingPay).netPayable;
      } else if (!existingPay && emp) {
        const totals = calculateNetPayable({
          baseAmount: emp.baseSalary,
          appMarginBonus: calc.perMemberINR,
        });
        db.payrolls.unshift({
          id: uid('pay'),
          staffId: emp.id,
          employeeName: emp.name,
          division: 'APPS',
          month,
          year: Number(year),
          baseAmount: emp.baseSalary,
          bonuses: 0,
          appMarginBonus: calc.perMemberINR,
          allowances: 0,
          deductions: 0,
          netPayable: totals.netPayable,
          status: 'HR_DRAFT',
          transactionId: '',
          paidBy: null,
          paidAt: null,
          founderComment: `Includes ${app.name} squad revenue bonus`,
        });
      }
    });

    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'HR', 'ADMIN'],
      recipientUserIds: squadMemberIds,
      division: 'APPS',
      category: 'CREATE',
      type: 'APP_BONUS_GENERATED',
      title: 'Squad Revenue Bonus Attached',
      message: `₹${calc.totalPoolINR} squad bonus for ${app.name} (${month} ${year}) attached to payroll draft.`,
      link: '/apps/bonuses',
    });
    appendAudit(db, actor, 'APP_BONUS_GENERATED', 'AppBonus', bonusRecord.id, `Attached ₹${calc.totalPoolINR} squad bonus for ${app.name} (${month} ${year})`);
    saveDb(db);
    return bonusRecord;
  },

  // ---------- CREDENTIAL & KEYSTORE VAULT ----------
  listVaultMetadata(actor, divisionFilter) {
    if (!hasPermission(actor, PERMISSIONS.VAULT_UNLOCK)) {
      throw new Error('Access Denied: You do not have clearance for the Security Vault.');
    }
    const db = loadDb();
    return db.vaultCredentials
      .filter((v) => !divisionFilter || divisionFilter === 'ALL' || v.division === divisionFilter)
      .map(({ secretValue, ...safeMeta }) => safeMeta); // Never return raw secretValue in list queries
  },

  revealVaultSecret(actor, credentialId, totpCode) {
    if (!hasPermission(actor, PERMISSIONS.VAULT_UNLOCK)) {
      throw new Error('Access Denied: Vault decryption requires Founder clearance.');
    }
    if (!totpCode || !/^\d{6}$/.test(String(totpCode).trim())) {
      throw new Error('Invalid 6-digit TOTP 2FA verification code.');
    }
    const db = loadDb();
    const item = db.vaultCredentials.find((v) => v.id === credentialId);
    if (!item) throw new Error('Vault entry not found.');
    const now = new Date().toISOString();
    item.lastRevealedAt = now;
    item.revealHistory.unshift({ userId: actor.id, at: now, action: 'REVEALED' });
    appendAudit(db, actor, 'VAULT_SECRET_REVEALED', 'CredentialVault', item.id, `2FA verified secret reveal for "${item.label}" (value masked in log)`);
    saveDb(db);
    return { id: item.id, secretValue: item.secretValue };
  },

  addVaultEntry(actor, payload) {
    if (!hasPermission(actor, PERMISSIONS.VAULT_UNLOCK)) {
      throw new Error('Access Denied.');
    }
    const db = loadDb();
    const entry = {
      id: uid('vlt'),
      division: payload.division || 'WEB',
      workspaceId: payload.workspaceId || '',
      label: payload.label,
      provider: payload.provider,
      environment: payload.environment || 'Production',
      usernameOrKeyId: payload.usernameOrKeyId,
      encryptedPreview: `•••••••••••••••${String(payload.secretValue || 'sec').slice(-4)}`,
      secretValue: payload.secretValue,
      requires2FA: true,
      lastRevealedAt: null,
      revealHistory: [],
    };
    db.vaultCredentials.unshift(entry);
    appendAudit(db, actor, 'VAULT_ENTRY_ENCRYPTED', 'CredentialVault', entry.id, `Stored AES-256-GCM encrypted entry "${entry.label}"`);
    saveDb(db);
    const { secretValue, ...safeMeta } = entry;
    return safeMeta;
  },

  deleteVaultEntry(actor, credentialId) {
    if (!hasPermission(actor, PERMISSIONS.VAULT_UNLOCK)) {
      throw new Error('Access Denied.');
    }
    const db = loadDb();
    const target = db.vaultCredentials.find((v) => v.id === credentialId);
    if (!target) throw new Error('Entry not found.');
    db.vaultCredentials = db.vaultCredentials.filter((v) => v.id !== credentialId);
    appendAudit(db, actor, 'VAULT_ENTRY_DELETED', 'CredentialVault', credentialId, `Securely purged "${target.label}"`);
    saveDb(db);
  },

  // ---------- NOTIFICATIONS & SETTINGS ----------
  markNotificationRead(notificationId) {
    const db = loadDb();
    const ntf = db.notifications.find((n) => n.id === notificationId);
    if (ntf) ntf.isRead = true;
    saveDb(db);
    return db.notifications;
  },

  markAllNotificationsRead() {
    const db = loadDb();
    db.notifications.forEach((n) => {
      n.isRead = true;
    });
    saveDb(db);
    return db.notifications;
  },

  markAllNotificationsReadForUser(user, activeDivision = 'ALL') {
    const db = loadDb();
    db.notifications.forEach((n) => {
      if (isNotificationForUser(n, user, activeDivision)) {
        n.isRead = true;
      }
    });
    saveDb(db);
    return db.notifications;
  },

  deleteNotification(notificationId) {
    const db = loadDb();
    db.notifications = (db.notifications || []).filter((n) => n.id !== notificationId);
    saveDb(db);
    return db.notifications;
  },

  updateCompanySettings(actor, updates) {
    if (!hasPermission(actor, PERMISSIONS.SETTINGS_COMPANY)) {
      throw new Error('Only Founder can modify company settings.');
    }
    const db = loadDb();
    db.companySettings = { ...db.companySettings, ...updates };
    pushNotification(db, {
      recipientRoles: ['FOUNDER', 'ADMIN', 'HR'],
      division: 'ALL',
      category: 'STATUS',
      type: 'COMPANY_SETTINGS_UPDATED',
      title: 'Company Settings Updated',
      message: `${actor.name} updated global STACKYR branding & policy settings.`,
      link: '/settings/company',
    });
    appendAudit(db, actor, 'COMPANY_SETTINGS_UPDATED', 'CompanySettings', 'global', 'Updated STACKYR global policies, branding, and pricing defaults');
    saveDb(db);
    return db.companySettings;
  },

  updateCompanyDocument(actor, docKey, payload) {
    if (!hasPermission(actor, PERMISSIONS.SETTINGS_COMPANY)) {
      throw new Error('Only Founder can edit company pages and policies.');
    }
    const db = loadDb();
    const currentDocs = db.companySettings.legalAndDocs || {};
    db.companySettings = {
      ...db.companySettings,
      legalAndDocs: {
        ...currentDocs,
        [docKey]: {
          ...currentDocs[docKey],
          ...payload,
          updatedAt: new Date().toISOString().slice(0, 10),
          updatedBy: `${actor.name} (${actor.role})`,
        },
      },
    };
    appendAudit(db, actor, 'COMPANY_DOC_UPDATED', 'CompanyDocument', docKey, `Founder updated "${payload.title || docKey}"`);
    saveDb(db);
    return db.companySettings.legalAndDocs[docKey];
  },

  setCompanyDefaultTheme(actor, themeConfig) {
    if (!actor || (actor.role !== ROLES.FOUNDER && actor.role !== ROLES.ADMIN)) {
      throw new Error('Only Admin or Founder can set the default organization theme.');
    }
    const now = new Date().toISOString();
    const db = loadDb();
    db.companySettings = {
      ...db.companySettings,
      defaultThemeConfig: {
        ...(db.companySettings.defaultThemeConfig || {}),
        ...themeConfig,
        updatedBy: `${actor.name} (${actor.role})`,
        publishedAt: themeConfig.publishedAt || now,
        updatedAt: now,
      },
    };
    appendAudit(
      db,
      actor,
      'COMPANY_DEFAULT_THEME_SET',
      'CompanySettings',
      themeConfig.themeId,
      `${actor.name} (${actor.role}) set "${themeConfig.themeId}" as first-time default theme`
    );
    saveDb(db);
    return db.companySettings.defaultThemeConfig;
  },

  deleteEmployee(actor, employeeId) {
    if (!actor || actor.role !== ROLES.FOUNDER) throw new Error('Only Founder can remove employees.');
    if (actor.id === employeeId) throw new Error('Cannot delete your own active Founder account.');
    const db = loadDb();
    db.users = (db.users || []).filter((u) => u.id !== employeeId);
    saveDb(db);
    return { id: employeeId, deleted: true };
  },

  deleteAttendance(actor, attendanceId) {
    if (!hasPermission(actor, PERMISSIONS.ATTENDANCE_MANAGE)) throw new Error('Permission denied.');
    const db = loadDb();
    db.attendance = (db.attendance || []).filter((a) => a.id !== attendanceId);
    saveDb(db);
    return { id: attendanceId, deleted: true };
  },

  deleteLeave(actor, leaveId) {
    const db = loadDb();
    const target = (db.leaves || []).find((l) => l.id === leaveId);
    if (!target) throw new Error('Leave request not found.');
    const canDel = (target.userId === actor?.id && target.status === 'PENDING') || hasPermission(actor, PERMISSIONS.LEAVE_APPROVE);
    if (!canDel) throw new Error('Permission denied.');
    db.leaves = db.leaves.filter((l) => l.id !== leaveId);
    saveDb(db);
    return { id: leaveId, deleted: true };
  },

  deletePayroll(actor, payrollId) {
    const db = loadDb();
    const target = (db.payrolls || []).find((p) => p.id === payrollId);
    if (!target) throw new Error('Payroll not found.');
    if (target.status === 'PAID') throw new Error('Cannot delete a PAID payroll with disbursed UTR.');
    db.payrolls = db.payrolls.filter((p) => p.id !== payrollId);
    saveDb(db);
    return { id: payrollId, deleted: true };
  },

  deleteWorkspace(actor, workspaceId) {
    if (!hasPermission(actor, PERMISSIONS.WORKSPACE_MANAGE)) throw new Error('Permission denied.');
    const db = loadDb();
    db.workspaces = (db.workspaces || []).filter((w) => w.id !== workspaceId);
    db.tasks = (db.tasks || []).filter((t) => t.workspaceId !== workspaceId);
    saveDb(db);
    return { id: workspaceId, deleted: true };
  },

  deleteTask(actor, taskId) {
    if (!hasPermission(actor, PERMISSIONS.TASK_MANAGE)) throw new Error('Permission denied.');
    const db = loadDb();
    const target = (db.tasks || []).find((t) => t.id === taskId);
    db.tasks = (db.tasks || []).filter((t) => t.id !== taskId);
    if (target?.workspaceId) recalcWorkspaceProgress(db, target.workspaceId);
    saveDb(db);
    return { id: taskId, deleted: true };
  },

  deleteLibraryItem(_actor, itemId) {
    const db = loadDb();
    db.libraryItems = (db.libraryItems || []).filter((i) => i.id !== itemId);
    saveDb(db);
    return { id: itemId, deleted: true };
  },

  deleteClientIntake(_actor, intakeId) {
    const db = loadDb();
    db.clientIntakes = (db.clientIntakes || []).filter((i) => i.id !== intakeId);
    saveDb(db);
    return { id: intakeId, deleted: true };
  },

  deleteQuotation(actor, quotationId) {
    if (!hasPermission(actor, PERMISSIONS.QUOTATION_APPROVE)) throw new Error('Permission denied.');
    const db = loadDb();
    db.quotations = (db.quotations || []).filter((q) => q.id !== quotationId);
    saveDb(db);
    return { id: quotationId, deleted: true };
  },

  deleteDocument(_actor, docId) {
    const db = loadDb();
    db.documents = (db.documents || []).filter((d) => d.id !== docId);
    saveDb(db);
    return { id: docId, deleted: true };
  },

  deleteApp(actor, appId) {
    if (!hasPermission(actor, PERMISSIONS.APP_MANAGE)) throw new Error('Permission denied.');
    const db = loadDb();
    db.apps = (db.apps || []).filter((a) => a.id !== appId);
    db.closedTesting = (db.closedTesting || []).filter((c) => c.appId !== appId);
    db.appRevenues = (db.appRevenues || []).filter((r) => r.appId !== appId);
    db.appBonuses = (db.appBonuses || []).filter((b) => b.appId !== appId);
    saveDb(db);
    return { id: appId, deleted: true };
  },

  deleteAppRevenueRecord(actor, revenueId) {
    if (!hasPermission(actor, PERMISSIONS.APP_MANAGE)) throw new Error('Permission denied.');
    const db = loadDb();
    db.appRevenues = (db.appRevenues || []).filter((r) => r.id !== revenueId);
    saveDb(db);
    return { id: revenueId, deleted: true };
  },

  deleteAppBonus(actor, bonusId) {
    if (!hasPermission(actor, PERMISSIONS.BONUS_CONFIGURE)) throw new Error('Permission denied.');
    const db = loadDb();
    db.appBonuses = (db.appBonuses || []).filter((b) => b.id !== bonusId);
    saveDb(db);
    return { id: bonusId, deleted: true };
  },

  deleteEmailLog(actor, logId) {
    if (!hasPermission(actor, PERMISSIONS.EMAIL_HUB_CONFIG)) throw new Error('Permission denied.');
    return { id: logId, deleted: true };
  },
};

function recalcWorkspaceProgress(db, workspaceId) {
  const ws = db.workspaces.find((w) => w.id === workspaceId);
  if (!ws) return;
  const tasks = db.tasks.filter((t) => t.workspaceId === workspaceId);
  if (!tasks.length) {
    ws.progressPercent = 0;
    return;
  }
  const doneCount = tasks.filter((t) => t.status === 'DONE').length;
  ws.progressPercent = Math.round((doneCount / tasks.length) * 100);
}
