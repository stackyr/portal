import {
  App,
  AppBonus,
  AppRevenue,
  Attendance,
  AuditLog,
  ClientIntake,
  ClosedTestingTracker,
  CompanySettings,
  Document,
  LeaveRequest,
  LibraryItem,
  Notification,
  Payroll,
  Quotation,
  Task,
  User,
  VaultCredential,
  Workspace,
} from '../models/index.js';
import {
  canAccessDivision,
  canViewEmployeeProfile,
  canViewEmployeeSalary,
  hasPermission,
  isNotificationForUser,
  PERMISSIONS,
  ROLES,
} from '../utils/permissions.js';
import { asyncHandler } from '../utils/uid.js';

export const getBootstrapState = asyncHandler(async (req, res) => {
  const viewer = req.user;
  const activeDivision = req.query.division || 'ALL';

  const [
    companySettingsDoc,
    userDocs,
    workspaceDocs,
    taskDocs,
    payrollDocs,
    attendanceDocs,
    leaveDocs,
    libraryDocs,
    intakeDocs,
    quotationDocs,
    documentDocs,
    appDocs,
    testingDocs,
    revenueDocs,
    bonusDocs,
    vaultDocs,
    notificationDocs,
    auditDocs,
  ] = await Promise.all([
    CompanySettings.findById('global'),
    User.find().sort({ employeeId: 1 }),
    Workspace.find().sort({ createdAt: -1 }),
    Task.find().sort({ createdAt: -1 }),
    Payroll.find().sort({ year: -1, createdAt: -1 }),
    Attendance.find().sort({ date: -1 }),
    LeaveRequest.find().sort({ createdAt: -1 }),
    LibraryItem.find().sort({ createdAt: -1 }),
    ClientIntake.find().sort({ createdAt: -1 }),
    Quotation.find().sort({ createdAt: -1 }),
    Document.find().sort({ createdAt: -1 }),
    App.find().sort({ createdAt: -1 }),
    ClosedTestingTracker.find(),
    AppRevenue.find().sort({ year: -1, createdAt: -1 }),
    AppBonus.find().sort({ year: -1, createdAt: -1 }),
    hasPermission(viewer, PERMISSIONS.VAULT_UNLOCK)
      ? VaultCredential.find().sort({ createdAt: -1 })
      : Promise.resolve([]),
    Notification.find().sort({ createdAt: -1 }),
    hasPermission(viewer, PERMISSIONS.AUDIT_READ)
      ? AuditLog.find().sort({ timestamp: -1 }).limit(150)
      : Promise.resolve([]),
  ]);

  const allWorkspaces = workspaceDocs.map((w) => w.toJSON());

  const users = userDocs
    .map((u) => u.toJSON())
    .filter((u) => canViewEmployeeProfile(viewer, u, allWorkspaces))
    .map((u) => (canViewEmployeeSalary(viewer, u) ? u : { ...u, baseSalary: null }));

  const workspaces = allWorkspaces.filter((w) => {
    if (!canAccessDivision(viewer, w.division)) return false;
    if (viewer.role === ROLES.STAFF) {
      return (w.memberIds || []).includes(viewer.id);
    }
    return true;
  });

  const visibleWsIds = new Set(workspaces.map((w) => w.id));
  const tasks = taskDocs
    .map((t) => t.toJSON())
    .filter((t) => visibleWsIds.has(t.workspaceId) || viewer.role === ROLES.FOUNDER);

  const payrolls = payrollDocs
    .map((p) => p.toJSON())
    .filter((p) => {
      if (viewer.role === ROLES.STAFF || viewer.role === ROLES.ADMIN) {
        return p.staffId === viewer.id;
      }
      if (viewer.role === ROLES.PAYOUT) {
        return ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'PAID', 'ON_HOLD'].includes(p.status);
      }
      return true;
    });

  const attendance = attendanceDocs
    .map((a) => a.toJSON())
    .filter((a) => hasPermission(viewer, PERMISSIONS.ATTENDANCE_MANAGE) || a.userId === viewer.id);

  const leaves = leaveDocs
    .map((l) => l.toJSON())
    .filter((l) => hasPermission(viewer, PERMISSIONS.LEAVE_APPROVE) || l.userId === viewer.id);

  const libraryItems = libraryDocs
    .map((i) => i.toJSON())
    .filter((item) => {
      if (!canAccessDivision(viewer, item.division)) return false;
      if (!item.isPublished) {
        return (
          item.authorId === viewer.id ||
          viewer.role === ROLES.ADMIN ||
          viewer.role === ROLES.FOUNDER
        );
      }
      return true;
    });

  const canWeb = canAccessDivision(viewer, 'WEB');
  const canApps = canAccessDivision(viewer, 'APPS');

  const clientIntakes = canWeb ? intakeDocs.map((d) => d.toJSON()) : [];
  const quotations = canWeb ? quotationDocs.map((d) => d.toJSON()) : [];
  const documents = canWeb ? documentDocs.map((d) => d.toJSON()) : [];

  const apps = canApps ? appDocs.map((d) => d.toJSON()) : [];
  const closedTesting = canApps ? testingDocs.map((d) => d.toJSON()) : [];
  const appRevenues =
    canApps && (hasPermission(viewer, PERMISSIONS.REVENUE_READ) || viewer.role === ROLES.STAFF)
      ? revenueDocs.map((d) => d.toJSON())
      : [];
  const appBonuses = canApps ? bonusDocs.map((d) => d.toJSON()) : [];

  const vaultCredentials = vaultDocs.map((v) => v.toJSON());
  const notifications = notificationDocs
    .map((n) => n.toJSON())
    .filter((n) => isNotificationForUser(n, viewer, activeDivision));
  const auditLogs = auditDocs.map((a) => a.toJSON());

  return res.json({
    data: {
      companySettings: companySettingsDoc ? companySettingsDoc.toJSON() : null,
      users,
      workspaces,
      tasks,
      payrolls,
      attendance,
      leaves,
      libraryItems,
      clientIntakes,
      quotations,
      documents,
      apps,
      closedTesting,
      appRevenues,
      appBonuses,
      vaultCredentials,
      notifications,
      auditLogs,
    },
  });
});
