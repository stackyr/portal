import { sanitizeLeanDoc } from '../models/plugins/toJsonPlugin.js';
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
    CompanySettings.findById('global').lean(),
    User.find().sort({ employeeId: 1 }).lean(),
    Workspace.find().sort({ createdAt: -1 }).lean(),
    Task.find().sort({ createdAt: -1 }).lean(),
    Payroll.find().sort({ year: -1, createdAt: -1 }).lean(),
    Attendance.find().sort({ date: -1 }).lean(),
    LeaveRequest.find().sort({ createdAt: -1 }).lean(),
    LibraryItem.find().sort({ createdAt: -1 }).lean(),
    ClientIntake.find().sort({ createdAt: -1 }).lean(),
    Quotation.find().sort({ createdAt: -1 }).lean(),
    Document.find().sort({ createdAt: -1 }).lean(),
    App.find().sort({ createdAt: -1 }).lean(),
    ClosedTestingTracker.find().lean(),
    AppRevenue.find().sort({ year: -1, createdAt: -1 }).lean(),
    AppBonus.find().sort({ year: -1, createdAt: -1 }).lean(),
    hasPermission(viewer, PERMISSIONS.VAULT_UNLOCK)
      ? VaultCredential.find().sort({ createdAt: -1 }).lean()
      : Promise.resolve([]),
    Notification.find().sort({ createdAt: -1 }).lean(),
    hasPermission(viewer, PERMISSIONS.AUDIT_READ)
      ? AuditLog.find().sort({ timestamp: -1 }).limit(150).lean()
      : Promise.resolve([]),
  ]);

  const allWorkspaces = workspaceDocs.map(sanitizeLeanDoc);

  const users = userDocs
    .map(sanitizeLeanDoc)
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
    .map(sanitizeLeanDoc)
    .filter((t) => visibleWsIds.has(t.workspaceId) || viewer.role === ROLES.FOUNDER);

  const payrolls = payrollDocs
    .map(sanitizeLeanDoc)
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
    .map(sanitizeLeanDoc)
    .filter((a) => hasPermission(viewer, PERMISSIONS.ATTENDANCE_MANAGE) || a.userId === viewer.id);

  const leaves = leaveDocs
    .map(sanitizeLeanDoc)
    .filter((l) => hasPermission(viewer, PERMISSIONS.LEAVE_APPROVE) || l.userId === viewer.id);

  const libraryItems = libraryDocs
    .map(sanitizeLeanDoc)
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

  const clientIntakes = canWeb ? intakeDocs.map(sanitizeLeanDoc) : [];
  const quotations = canWeb ? quotationDocs.map(sanitizeLeanDoc) : [];
  const documents = canWeb ? documentDocs.map(sanitizeLeanDoc) : [];

  const apps = canApps ? appDocs.map(sanitizeLeanDoc) : [];
  const closedTesting = canApps ? testingDocs.map(sanitizeLeanDoc) : [];
  const appRevenues =
    canApps && (hasPermission(viewer, PERMISSIONS.REVENUE_READ) || viewer.role === ROLES.STAFF)
      ? revenueDocs.map(sanitizeLeanDoc)
      : [];
  const appBonuses = canApps ? bonusDocs.map(sanitizeLeanDoc) : [];

  const vaultCredentials = vaultDocs.map(sanitizeLeanDoc);
  const notifications = notificationDocs
    .map(sanitizeLeanDoc)
    .filter((n) => isNotificationForUser(n, viewer, activeDivision));
  const auditLogs = auditDocs.map(sanitizeLeanDoc);

  return res.json({
    data: {
      companySettings: companySettingsDoc ? sanitizeLeanDoc(companySettingsDoc) : null,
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
