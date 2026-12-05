import bcrypt from 'bcryptjs';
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
  EmailLog,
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
  encryptTotpSecret,
  encryptVaultSecret,
  maskSecretPreview,
} from '../services/vaultCryptoService.js';
import { env } from '../config/env.js';
import {
  INITIAL_APP_BONUSES,
  INITIAL_APP_REVENUES,
  INITIAL_APPS,
  INITIAL_ATTENDANCE,
  INITIAL_AUDIT_LOGS,
  INITIAL_CLIENT_INTAKES,
  INITIAL_CLOSED_TESTING,
  INITIAL_COMPANY_SETTINGS,
  INITIAL_DOCUMENTS,
  INITIAL_LEAVES,
  INITIAL_LIBRARY_ITEMS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYROLLS,
  INITIAL_QUOTATIONS,
  INITIAL_TASKS,
  INITIAL_USERS,
  INITIAL_VAULT_CREDENTIALS,
  INITIAL_WORKSPACES,
} from './seedData.js';

export async function seedDatabase({
  force = false,
  mode = env.isTest ? 'demo' : 'fresh',
} = {}) {
  if (!force) {
    const existingUsers = await User.countDocuments();
    if (existingUsers > 0) {
      return { seeded: false, reason: 'already-populated' };
    }
  } else {
    await Promise.all([
      CompanySettings.deleteMany({}),
      User.deleteMany({}),
      Workspace.deleteMany({}),
      Task.deleteMany({}),
      Payroll.deleteMany({}),
      Attendance.deleteMany({}),
      LeaveRequest.deleteMany({}),
      LibraryItem.deleteMany({}),
      ClientIntake.deleteMany({}),
      Quotation.deleteMany({}),
      Document.deleteMany({}),
      App.deleteMany({}),
      ClosedTestingTracker.deleteMany({}),
      AppRevenue.deleteMany({}),
      AppBonus.deleteMany({}),
      VaultCredential.deleteMany({}),
      Notification.deleteMany({}),
      EmailLog.deleteMany({}),
      AuditLog.collection.deleteMany({}),
    ]);
  }

  const saltRounds = env.isTest ? 4 : 10;

  if (mode === 'fresh') {
    const founderTemplate = INITIAL_USERS.find((u) => u.role === 'FOUNDER') || INITIAL_USERS[0];
    const founderPassword = env.FOUNDER_PASSWORD || founderTemplate.password || 'password123';
    const founderEmail = (env.FOUNDER_EMAIL || founderTemplate.email).trim().toLowerCase();
    const founderName = (env.FOUNDER_NAME || founderTemplate.name).trim();

    await CompanySettings.create({
      ...INITIAL_COMPANY_SETTINGS,
      emailSettings: {
        enabled: env.EMAIL_ENABLED,
        provider: env.EMAIL_PROVIDER || 'AUTO_FREE',
        smtpHost: env.SMTP_HOST || '',
        smtpPort: env.SMTP_PORT || 587,
        smtpSecure: Boolean(env.SMTP_SECURE),
        smtpUser: env.SMTP_USER || '',
        smtpPassEncrypted: '',
        fromName: env.SMTP_FROM_NAME || 'STACKYR Master OS',
        fromEmail: env.SMTP_FROM_EMAIL || env.SMTP_USER || founderEmail,
        portalUrl: env.PORTAL_URL || 'http://localhost:5173',
        portalAlerts: {
          approvals: true,
          payrollAndPayout: true,
          tasksAndWorkspaces: true,
          leavesAndAttendance: true,
          appsAndReleases: true,
          webAndQuotations: true,
          securityAndAuth: true,
          companyUpdates: true,
        },
      },
    });

    await User.create({
      _id: founderTemplate._id || 'usr_founder',
      employeeId: founderTemplate.employeeId || 'STK-0001',
      name: founderName,
      email: founderEmail,
      passwordHash: await bcrypt.hash(founderPassword, saltRounds),
      role: 'FOUNDER',
      division: 'ALL',
      assignedDivisions: ['WEB', 'APPS'],
      designation: founderTemplate.designation || 'Founder & Chief Architect',
      baseSalary: founderTemplate.baseSalary || 280000,
      status: 'ACTIVE',
      twoFactorEnabled: true,
      totpSecretEncrypted: encryptTotpSecret(founderTemplate.totpSecret || 'JBSWY3DPEHPK3PXP'),
      joinedAt: new Date().toISOString().slice(0, 10),
      phone: founderTemplate.phone || '+91 98200 11001',
      avatarColor: founderTemplate.avatarColor || '#22D3EE',
      tokenVersion: 0,
    });

    await AuditLog.create({
      _id: 'aud_fresh_init',
      userId: founderTemplate._id || 'usr_founder',
      actorName: founderName,
      action: 'SYSTEM_INITIALIZED_FRESH',
      resourceType: 'CompanySettings',
      resourceId: 'global',
      ipAddress: '127.0.0.1',
      userAgent: 'STACKYR-Bootstrap/1.0',
      timestamp: new Date().toISOString(),
      metadata: 'Database reset to clean Founder-only production state (all demo operational data purged)',
    });

    return { seeded: true, mode: 'fresh', users: 1, founderEmail };
  }
  const userDocs = await Promise.all(
    INITIAL_USERS.map(async (u) => {
      const { password, totpSecret, ...rest } = u;
      return {
        ...rest,
        passwordHash: await bcrypt.hash(password, saltRounds),
        totpSecretEncrypted: totpSecret ? encryptTotpSecret(totpSecret) : '',
      };
    })
  );

  const vaultDocs = INITIAL_VAULT_CREDENTIALS.map((v) => {
    const { secretValue, ...rest } = v;
    return {
      ...rest,
      encryptedPreview: maskSecretPreview(secretValue),
      encryptedPayload: encryptVaultSecret(secretValue),
    };
  });

  await CompanySettings.create(INITIAL_COMPANY_SETTINGS);
  await User.insertMany(userDocs);
  await Workspace.insertMany(INITIAL_WORKSPACES);
  await Task.insertMany(INITIAL_TASKS);
  await Payroll.insertMany(INITIAL_PAYROLLS);
  await Attendance.insertMany(INITIAL_ATTENDANCE);
  await LeaveRequest.insertMany(INITIAL_LEAVES);
  await LibraryItem.insertMany(INITIAL_LIBRARY_ITEMS);
  await ClientIntake.insertMany(INITIAL_CLIENT_INTAKES);
  await Quotation.insertMany(INITIAL_QUOTATIONS);
  await Document.insertMany(INITIAL_DOCUMENTS);
  await App.insertMany(INITIAL_APPS);
  await ClosedTestingTracker.insertMany(INITIAL_CLOSED_TESTING);
  await AppRevenue.insertMany(INITIAL_APP_REVENUES);
  await AppBonus.insertMany(INITIAL_APP_BONUSES);
  await VaultCredential.insertMany(vaultDocs);
  await Notification.insertMany(INITIAL_NOTIFICATIONS);
  await AuditLog.insertMany(INITIAL_AUDIT_LOGS);

  return { seeded: true, users: userDocs.length };
}
