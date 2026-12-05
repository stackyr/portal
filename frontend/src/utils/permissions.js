export const ROLES = {
  FOUNDER: 'FOUNDER',
  PAYOUT: 'PAYOUT',
  HR: 'HR',
  ADMIN: 'ADMIN',
  STAFF: 'STAFF',
};

export const DIVISIONS = {
  WEB: 'WEB',
  APPS: 'APPS',
  ALL: 'ALL',
};

export const PERMISSIONS = {
  COMPANY_READ: 'COMPANY_READ',
  COMPANY_WRITE: 'COMPANY_WRITE',
  EMPLOYEE_READ: 'EMPLOYEE_READ',
  EMPLOYEE_MANAGE: 'EMPLOYEE_MANAGE',
  SALARY_VIEW_ALL: 'SALARY_VIEW_ALL',
  SALARY_MANAGE: 'SALARY_MANAGE',
  ATTENDANCE_MANAGE: 'ATTENDANCE_MANAGE',
  ATTENDANCE_SELF: 'ATTENDANCE_SELF',
  LEAVE_APPROVE: 'LEAVE_APPROVE',
  LEAVE_REQUEST: 'LEAVE_REQUEST',
  PAYROLL_DRAFT: 'PAYROLL_DRAFT',
  PAYROLL_APPROVE: 'PAYROLL_APPROVE',
  PAYROLL_READ_APPROVED: 'PAYROLL_READ_APPROVED',
  PAYOUT_DISBURSE: 'PAYOUT_DISBURSE',
  PAYSLIP_GENERATE: 'PAYSLIP_GENERATE',
  WORKSPACE_MANAGE: 'WORKSPACE_MANAGE',
  WORKSPACE_READ: 'WORKSPACE_READ',
  TASK_MANAGE: 'TASK_MANAGE',
  TASK_UPDATE: 'TASK_UPDATE',
  LIBRARY_READ_AUTHORIZED: 'LIBRARY_READ_AUTHORIZED',
  LIBRARY_SUBMIT: 'LIBRARY_SUBMIT',
  LIBRARY_MANAGE: 'LIBRARY_MANAGE',
  LIBRARY_PUBLISH: 'LIBRARY_PUBLISH',
  QUOTATION_CREATE: 'QUOTATION_CREATE',
  QUOTATION_APPROVE: 'QUOTATION_APPROVE',
  DOCUMENT_MANAGE: 'DOCUMENT_MANAGE',
  VAULT_UNLOCK: 'VAULT_UNLOCK',
  APP_MANAGE: 'APP_MANAGE',
  TESTING_MANAGE: 'TESTING_MANAGE',
  RELEASE_APPROVE: 'RELEASE_APPROVE',
  REVENUE_READ: 'REVENUE_READ',
  BONUS_CONFIGURE: 'BONUS_CONFIGURE',
  AUDIT_READ: 'AUDIT_READ',
  SETTINGS_COMPANY: 'SETTINGS_COMPANY',
  EMAIL_HUB_SEND: 'EMAIL_HUB_SEND',
  EMAIL_HUB_CONFIG: 'EMAIL_HUB_CONFIG',
};

export const ROLE_PERMISSIONS = {
  [ROLES.FOUNDER]: [
    PERMISSIONS.COMPANY_READ,
    PERMISSIONS.COMPANY_WRITE,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.EMPLOYEE_MANAGE,
    PERMISSIONS.SALARY_VIEW_ALL,
    PERMISSIONS.SALARY_MANAGE,
    PERMISSIONS.ATTENDANCE_MANAGE,
    PERMISSIONS.ATTENDANCE_SELF,
    PERMISSIONS.LEAVE_APPROVE,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.PAYROLL_DRAFT,
    PERMISSIONS.PAYROLL_APPROVE,
    PERMISSIONS.PAYROLL_READ_APPROVED,
    PERMISSIONS.PAYSLIP_GENERATE,
    PERMISSIONS.WORKSPACE_MANAGE,
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.TASK_MANAGE,
    PERMISSIONS.TASK_UPDATE,
    PERMISSIONS.LIBRARY_READ_AUTHORIZED,
    PERMISSIONS.LIBRARY_SUBMIT,
    PERMISSIONS.LIBRARY_MANAGE,
    PERMISSIONS.LIBRARY_PUBLISH,
    PERMISSIONS.QUOTATION_CREATE,
    PERMISSIONS.QUOTATION_APPROVE,
    PERMISSIONS.DOCUMENT_MANAGE,
    PERMISSIONS.VAULT_UNLOCK,
    PERMISSIONS.APP_MANAGE,
    PERMISSIONS.TESTING_MANAGE,
    PERMISSIONS.RELEASE_APPROVE,
    PERMISSIONS.REVENUE_READ,
    PERMISSIONS.BONUS_CONFIGURE,
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.SETTINGS_COMPANY,
    PERMISSIONS.EMAIL_HUB_SEND,
    PERMISSIONS.EMAIL_HUB_CONFIG,
  ],
  [ROLES.PAYOUT]: [
    PERMISSIONS.COMPANY_READ,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.SALARY_VIEW_ALL,
    PERMISSIONS.ATTENDANCE_SELF,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.PAYROLL_READ_APPROVED,
    PERMISSIONS.PAYOUT_DISBURSE,
    PERMISSIONS.PAYSLIP_GENERATE,
    PERMISSIONS.REVENUE_READ,
  ],
  [ROLES.HR]: [
    PERMISSIONS.COMPANY_READ,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.EMPLOYEE_MANAGE,
    PERMISSIONS.SALARY_VIEW_ALL,
    PERMISSIONS.SALARY_MANAGE,
    PERMISSIONS.ATTENDANCE_MANAGE,
    PERMISSIONS.ATTENDANCE_SELF,
    PERMISSIONS.LEAVE_APPROVE,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.PAYROLL_DRAFT,
    PERMISSIONS.PAYSLIP_GENERATE,
    PERMISSIONS.BONUS_CONFIGURE,
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.EMAIL_HUB_SEND,
  ],
  [ROLES.ADMIN]: [
    PERMISSIONS.COMPANY_READ,
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.EMPLOYEE_MANAGE,
    PERMISSIONS.ATTENDANCE_MANAGE,
    PERMISSIONS.ATTENDANCE_SELF,
    PERMISSIONS.LEAVE_APPROVE,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.WORKSPACE_MANAGE,
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.TASK_MANAGE,
    PERMISSIONS.TASK_UPDATE,
    PERMISSIONS.LIBRARY_READ_AUTHORIZED,
    PERMISSIONS.LIBRARY_SUBMIT,
    PERMISSIONS.LIBRARY_MANAGE,
    PERMISSIONS.LIBRARY_PUBLISH,
    PERMISSIONS.QUOTATION_CREATE,
    PERMISSIONS.QUOTATION_APPROVE,
    PERMISSIONS.DOCUMENT_MANAGE,
    PERMISSIONS.APP_MANAGE,
    PERMISSIONS.TESTING_MANAGE,
    PERMISSIONS.REVENUE_READ,
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.EMAIL_HUB_SEND,
  ],
  [ROLES.STAFF]: [
    PERMISSIONS.EMPLOYEE_READ,
    PERMISSIONS.ATTENDANCE_SELF,
    PERMISSIONS.LEAVE_REQUEST,
    PERMISSIONS.WORKSPACE_READ,
    PERMISSIONS.TASK_UPDATE,
    PERMISSIONS.LIBRARY_READ_AUTHORIZED,
    PERMISSIONS.LIBRARY_SUBMIT,
    PERMISSIONS.PAYSLIP_GENERATE,
  ],
};

export function getUserPermissions(user) {
  if (!user) return [];
  const base = ROLE_PERMISSIONS[user.role] || [];
  const custom = Array.isArray(user.permissions) ? user.permissions : [];
  return Array.from(new Set([...base, ...custom]));
}

export function hasPermission(user, permission) {
  if (!user) return false;
  if (!permission) return true;
  const perms = getUserPermissions(user);
  return perms.includes(permission);
}

export function hasAnyPermission(user, permissions = []) {
  if (!permissions.length) return true;
  return permissions.some((p) => hasPermission(user, p));
}

export function getAllowedDivisions(user) {
  if (!user) return [];
  if (user.role === ROLES.FOUNDER || user.role === ROLES.HR || user.role === ROLES.PAYOUT) {
    return [DIVISIONS.ALL, DIVISIONS.WEB, DIVISIONS.APPS];
  }
  if (user.role === ROLES.ADMIN) {
    const assigned = user.assignedDivisions?.length ? user.assignedDivisions : [user.division || DIVISIONS.WEB];
    if (assigned.includes(DIVISIONS.WEB) && assigned.includes(DIVISIONS.APPS)) {
      return [DIVISIONS.ALL, DIVISIONS.WEB, DIVISIONS.APPS];
    }
    return assigned.filter((d) => d === DIVISIONS.WEB || d === DIVISIONS.APPS);
  }
  // STAFF: strict single division
  return [user.division === DIVISIONS.APPS ? DIVISIONS.APPS : DIVISIONS.WEB];
}

export function canAccessDivision(user, targetDivision) {
  if (!user) return false;
  if (!targetDivision || targetDivision === 'SHARED') return true;
  const allowed = getAllowedDivisions(user);
  if (allowed.includes(DIVISIONS.ALL)) return true;
  if (targetDivision === DIVISIONS.ALL) return allowed.includes(DIVISIONS.ALL);
  return allowed.includes(targetDivision);
}

export function canViewEmployeeSalary(viewer, targetEmployee) {
  if (!viewer || !targetEmployee) return false;
  if (viewer.id === targetEmployee.id) return true;
  return hasPermission(viewer, PERMISSIONS.SALARY_VIEW_ALL);
}

export function canViewEmployeeProfile(viewer, targetEmployee, workspaces = []) {
  if (!viewer || !targetEmployee) return false;
  if (viewer.id === targetEmployee.id) return true;
  if (
    viewer.role === ROLES.FOUNDER ||
    viewer.role === ROLES.HR ||
    viewer.role === ROLES.PAYOUT ||
    viewer.role === ROLES.ADMIN
  ) {
    return true;
  }
  if (targetEmployee.role === ROLES.FOUNDER || targetEmployee.role === ROLES.HR) {
    return true;
  }
  return workspaces.some(
    (w) => w.memberIds?.includes(viewer.id) && w.memberIds?.includes(targetEmployee.id)
  );
}

export function canAccessApprovalsHub(user, workspaces = []) {
  if (!user) return false;
  if ([ROLES.FOUNDER, ROLES.ADMIN, ROLES.HR].includes(user.role)) return true;
  return (workspaces || []).some((w) => w.teamLeaderId === user.id);
}

export function isNotificationForUser(ntf, user, activeDivision = 'ALL') {
  if (!ntf || !user) return false;
  if (Array.isArray(ntf.dismissedByUserIds) && ntf.dismissedByUserIds.includes(user.id)) {
    return false;
  }
  const activeDivMatch =
    activeDivision === 'ALL' || !ntf.division || ntf.division === 'ALL' || ntf.division === activeDivision;
  if (!activeDivMatch) return false;

  const hasUserTargets = Array.isArray(ntf.recipientUserIds) && ntf.recipientUserIds.length > 0;
  const isDirectUser = hasUserTargets && ntf.recipientUserIds.includes(user.id);
  if (isDirectUser) return true;

  const roleMatch = !ntf.recipientRoles?.length || ntf.recipientRoles.includes(user.role);
  const divMatch = !ntf.division || ntf.division === 'ALL' || canAccessDivision(user, ntf.division);
  return roleMatch && divMatch;
}

export function canAccessRoute(user, { roles, permissions, division } = {}) {
  if (!user) return false;
  if (user.role === ROLES.FOUNDER) return true;
  if (roles && roles.length && !roles.includes(user.role)) return false;
  if (permissions && permissions.length && !hasAnyPermission(user, permissions)) return false;
  if (division && !canAccessDivision(user, division)) return false;
  return true;
}
