import { ApiError } from '../middleware/errorHandler.js';
import {
  App,
  AppBonus,
  AppRevenue,
  ClosedTestingTracker,
  CompanySettings,
  Payroll,
  User,
  Workspace,
} from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import {
  calculateAppMargin,
  calculateNetPayable,
  calculateSquadBonus,
} from '../utils/calculations.js';
import { canAccessDivision, hasPermission, PERMISSIONS, ROLES } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

function assertAppsAccess(user) {
  if (!canAccessDivision(user, 'APPS')) {
    throw new ApiError(403, 'Access restricted to STACKYR Apps division or executive oversight.');
  }
}

export const listApps = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const rows = await App.find().sort({ createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const createApp = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const payload = req.body;
  const appId = uid('app');

  const app = await App.create({
    _id: appId,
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
  });

  await ClosedTestingTracker.create({
    _id: uid('tst'),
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

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
    division: 'APPS',
    category: 'CREATE',
    type: 'APP_CREATED',
    title: 'New App Registered in Studio',
    message: `${req.user.name} registered "${app.name}" (${app.platform}).`,
    link: `/apps/studio/${app.id}`,
  });

  await appendAudit({
    actor: req.user,
    action: 'APP_CREATED',
    resourceType: 'App',
    resourceId: app.id,
    metadata: `Registered ${app.name} (${app.packageName})`,
    req,
  });

  return res.status(201).json({ data: app.toJSON(), message: 'App registered in studio.' });
});

export const toggleChecklistItem = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const { id, stage, itemId } = req.params;
  const app = await App.findById(id);
  if (!app) throw new ApiError(404, 'App not found.');

  const list = app.checklists?.[stage];
  if (!Array.isArray(list)) throw new ApiError(400, 'Invalid checklist stage.');

  const target = list.find((c) => c.id === itemId);
  if (!target) throw new ApiError(404, 'Checklist item not found.');

  target.done = !target.done;
  app.markModified(`checklists.${stage}`);
  await app.save();

  return res.json({ data: app.toJSON(), message: 'Checklist item updated.' });
});

export const advanceAppReleaseStage = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const { stage: nextStage } = req.body;
  const app = await App.findById(req.params.id);
  if (!app) throw new ApiError(404, 'App not found.');

  if (nextStage === 'LIVE') {
    if (!hasPermission(req.user, PERMISSIONS.RELEASE_APPROVE)) {
      throw new ApiError(403, 'Founder approval is mandatory for production Play Store releases.');
    }
    if (!app.founderReleaseApproved) {
      throw new ApiError(400, 'Approve production release authorization before marking LIVE.');
    }
    app.playConsoleStatus = 'PRODUCTION_VERIFIED_LIVE';
  } else if (nextStage === 'PLAY_REVIEW') {
    app.playConsoleStatus = 'IN_PLAY_REVIEW';
  } else if (nextStage === 'CLOSED_TESTING') {
    app.playConsoleStatus = 'CLOSED_TESTING';
  }

  app.releaseStage = nextStage;
  await app.save();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
    division: 'APPS',
    category: nextStage === 'LIVE' ? 'COMPLETE' : nextStage === 'PLAY_REVIEW' ? 'APPROVAL' : 'STATUS',
    type: 'APP_RELEASE_UPDATED',
    title: nextStage === 'PLAY_REVIEW' ? 'App Release Approval Needed' : `Release Stage: ${nextStage}`,
    message: `${app.name} moved to ${nextStage} by ${req.user.name}.`,
    link: nextStage === 'PLAY_REVIEW' ? '/approvals' : '/apps/pipeline',
  });

  await appendAudit({
    actor: req.user,
    action: 'APP_STAGE_UPDATED',
    resourceType: 'AppRelease',
    resourceId: app.id,
    metadata: `${app.name} moved to ${nextStage}`,
    req,
  });

  return res.json({ data: app.toJSON(), message: `Release stage moved to ${nextStage}.` });
});

export const approveAppProductionRelease = asyncHandler(async (req, res) => {
  const app = await App.findById(req.params.id);
  if (!app) throw new ApiError(404, 'App not found.');

  app.founderReleaseApproved = true;
  if (Array.isArray(app.checklists?.PLAY_REVIEW)) {
    app.checklists.PLAY_REVIEW.forEach((c) => {
      c.done = true;
    });
    app.markModified('checklists.PLAY_REVIEW');
  }
  await app.save();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
    division: 'APPS',
    category: 'COMPLETE',
    type: 'APP_RELEASE_APPROVED',
    title: 'Production Release Authorized',
    message: `Founder authorized ${app.name} for Play Store production submission.`,
    link: '/apps/pipeline',
  });

  await appendAudit({
    actor: req.user,
    action: 'RELEASE_APPROVED',
    resourceType: 'AppRelease',
    resourceId: app.id,
    metadata: `Founder authorized production release for ${app.name}`,
    req,
  });

  return res.json({ data: app.toJSON(), message: 'Production release authorized.' });
});

export const listClosedTesting = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const rows = await ClosedTestingTracker.find();
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const updateClosedTestingDay = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const { id: appId, dayNumber } = req.params;
  const { activeTesters, optedInTesters, note, status } = req.body;

  const tracker = await ClosedTestingTracker.findOne({ appId });
  if (!tracker) throw new ApiError(404, 'Testing tracker not found.');

  const dayObj = tracker.days.find((d) => d.day === Number(dayNumber));
  if (!dayObj) throw new ApiError(400, 'Invalid day number.');

  dayObj.status = status || 'COMPLETED';
  dayObj.activeTesters = Number(activeTesters) || 0;
  dayObj.note = note || '';

  if (optedInTesters !== undefined) {
    tracker.optedInTesters = Number(optedInTesters);
  }
  tracker.dailyActiveTesters = dayObj.activeTesters;
  tracker.retentionPercent =
    tracker.optedInTesters > 0
      ? Number(((tracker.dailyActiveTesters / tracker.optedInTesters) * 100).toFixed(1))
      : 0;

  tracker.markModified('days');
  await tracker.save();

  return res.json({ data: tracker.toJSON(), message: `Logged Day ${dayNumber} testing metrics.` });
});

export const listAppRevenues = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const rows = await AppRevenue.find().sort({ year: -1, createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const saveAppRevenue = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const payload = req.body;
  const settings = await CompanySettings.findById('global').lean();
  const defaultFee = settings?.appFeeDefaults?.iapServiceFeePercent ?? 15;

  const rec = await AppRevenue.create({
    _id: uid('rev'),
    appId: payload.appId,
    month: payload.month,
    year: Number(payload.year),
    admobINR: Number(payload.admobINR) || 0,
    iapINR: Number(payload.iapINR) || 0,
    otherRevenueINR: Number(payload.otherRevenueINR) || 0,
    platformFeeRatePercent: Number(payload.platformFeeRatePercent ?? defaultFee),
    customPlatformFeesINR:
      payload.customPlatformFeesINR !== undefined && payload.customPlatformFeesINR !== ''
        ? Number(payload.customPlatformFeesINR)
        : null,
    adSpendINR: Number(payload.adSpendINR) || 0,
    operationalCostINR: Number(payload.operationalCostINR) || 0,
    squadCostINR: Number(payload.squadCostINR) || 0,
  });

  const app = await App.findById(payload.appId);
  if (app) {
    const margin = calculateAppMargin(rec.toJSON());
    app.monthlyRevenueINR = margin.totalRevenue;
    app.monthlyExpensesINR = margin.totalExpenses;
    await app.save();
  }

  return res.status(201).json({ data: rec.toJSON(), message: 'App revenue & margin saved.' });
});

export const listAppBonuses = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const rows = await AppBonus.find().sort({ year: -1, createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const generateSquadBonus = asyncHandler(async (req, res) => {
  const { appId, month, year, minMarginThresholdINR = 10000, bonusType = 'PERCENT', bonusValue = 10 } =
    req.body;

  const duplicate = await AppBonus.findOne({ appId, month, year: Number(year) });
  if (duplicate) {
    throw new ApiError(
      409,
      `Bonus already generated for this app in ${month} ${year}. Double-counting prevented.`
    );
  }

  const [app, rev] = await Promise.all([
    App.findById(appId),
    AppRevenue.findOne({ appId, month, year: Number(year) }).sort({ createdAt: -1 }),
  ]);
  if (!app || !rev) {
    throw new ApiError(404, 'No revenue record found for the selected app and month.');
  }

  const margin = calculateAppMargin(rev.toJSON());
  const ws = await Workspace.findById(app.workspaceId);
  const squadUsers = ws?.memberIds?.length
    ? await User.find({ _id: { $in: ws.memberIds }, role: ROLES.STAFF }).lean()
    : [];
  const squadMemberIds = squadUsers.map((u) => String(u._id));

  const calc = calculateSquadBonus({
    netMarginINR: margin.netMarginINR,
    minMarginThresholdINR,
    bonusType,
    bonusValue,
    squadMemberIds,
  });

  if (!calc.eligible) {
    throw new ApiError(
      400,
      `Net margin (${margin.netMarginINR} INR) does not meet threshold or squad has no eligible staff.`
    );
  }

  const bonus = await AppBonus.create({
    _id: uid('bon'),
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
  });

  for (const emp of squadUsers) {
    const staffId = String(emp._id);
    const existingPay = await Payroll.findOne({
      staffId,
      month,
      year: Number(year),
      status: { $ne: 'CANCELLED' },
    });

    if (existingPay && existingPay.status === 'HR_DRAFT') {
      existingPay.appMarginBonus += calc.perMemberINR;
      existingPay.netPayable = calculateNetPayable(existingPay.toJSON()).netPayable;
      await existingPay.save();
    } else if (!existingPay) {
      const totals = calculateNetPayable({
        baseAmount: emp.baseSalary,
        appMarginBonus: calc.perMemberINR,
      });
      await Payroll.create({
        _id: uid('pay'),
        staffId,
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
  }

  await pushNotification({
    recipientRoles: ['FOUNDER', 'HR', 'ADMIN'],
    recipientUserIds: squadMemberIds,
    division: 'APPS',
    category: 'CREATE',
    type: 'APP_BONUS_GENERATED',
    title: 'Squad Revenue Bonus Attached',
    message: `₹${calc.totalPoolINR} squad bonus for ${app.name} (${month} ${year}) attached to payroll draft.`,
    link: '/apps/bonuses',
  });

  await appendAudit({
    actor: req.user,
    action: 'APP_BONUS_GENERATED',
    resourceType: 'AppBonus',
    resourceId: bonus.id,
    metadata: `Attached ₹${calc.totalPoolINR} squad bonus for ${app.name} (${month} ${year})`,
    req,
  });

  return res.status(201).json({ data: bonus.toJSON(), message: 'Squad bonus attached to payroll.' });
});

export const deleteApp = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const app = await App.findById(req.params.id);
  if (!app) throw new ApiError(404, 'App not found.');

  await Promise.all([
    App.deleteOne({ _id: app.id }),
    ClosedTestingTracker.deleteMany({ appId: app.id }),
    AppRevenue.deleteMany({ appId: app.id }),
    AppBonus.deleteMany({ appId: app.id }),
  ]);

  await appendAudit({
    actor: req.user,
    action: 'APP_DELETED',
    resourceType: 'App',
    resourceId: app.id,
    metadata: `Deleted app "${app.name}" (${app.packageName}) and associated studio records`,
    req,
  });

  return res.json({ data: { id: app.id, deleted: true }, message: 'App deleted.' });
});

export const deleteAppRevenue = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const rec = await AppRevenue.findById(req.params.id);
  if (!rec) throw new ApiError(404, 'App revenue record not found.');

  const targetAppId = rec.appId;
  await AppRevenue.deleteOne({ _id: rec.id });

  const app = await App.findById(targetAppId);
  if (app) {
    const latest = await AppRevenue.findOne({ appId: targetAppId }).sort({ year: -1, createdAt: -1 });
    if (latest) {
      const margin = calculateAppMargin(latest.toJSON());
      app.monthlyRevenueINR = margin.totalRevenue;
      app.monthlyExpensesINR = margin.totalExpenses;
    } else {
      app.monthlyRevenueINR = 0;
      app.monthlyExpensesINR = 0;
    }
    await app.save();
  }

  await appendAudit({
    actor: req.user,
    action: 'APP_REVENUE_DELETED',
    resourceType: 'AppRevenue',
    resourceId: rec.id,
    metadata: `Deleted ${rec.month} ${rec.year} revenue record for ${targetAppId}`,
    req,
  });

  return res.json({ data: { id: rec.id, deleted: true }, message: 'Revenue record deleted.' });
});

export const deleteAppBonus = asyncHandler(async (req, res) => {
  assertAppsAccess(req.user);
  const bonus = await AppBonus.findById(req.params.id);
  if (!bonus) throw new ApiError(404, 'App bonus record not found.');

  await AppBonus.deleteOne({ _id: bonus.id });
  await appendAudit({
    actor: req.user,
    action: 'APP_BONUS_DELETED',
    resourceType: 'AppBonus',
    resourceId: bonus.id,
    metadata: `Deleted squad bonus for ${bonus.appId} (${bonus.month} ${bonus.year})`,
    req,
  });

  return res.json({ data: { id: bonus.id, deleted: true }, message: 'Squad bonus deleted.' });
});
