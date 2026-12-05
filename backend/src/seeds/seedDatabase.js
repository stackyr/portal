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

export async function seedDatabase({ force = false } = {}) {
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
      AuditLog.collection.deleteMany({}),
    ]);
  }

  const saltRounds = env.isTest ? 4 : 10;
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
