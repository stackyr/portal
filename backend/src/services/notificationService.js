import { waitUntil } from '@vercel/functions';
import { env } from '../config/env.js';
import { Notification, User } from '../models/index.js';
import { canAccessDivision } from '../utils/permissions.js';
import { uid } from '../utils/uid.js';
import { getEffectiveEmailConfig, sendPortalEmail } from './emailService.js';

function resolveAlertPreferenceKey(type = '', category = '') {
  const key = `${type}_${category}`.toUpperCase();
  if (/VAULT|2FA|TOTP|PASSWORD|SECURITY|LOGIN|ROLE/.test(key)) return 'securityAndAuth';
  if (/PAYROLL|PAYOUT|DISBURSE|SALARY/.test(key)) return 'payrollAndPayout';
  if (/LEAVE|ATTENDANCE/.test(key)) return 'leavesAndAttendance';
  if (/TASK|WORKSPACE|SQUAD/.test(key)) return 'tasksAndWorkspaces';
  if (/APP|RELEASE|TESTING|BONUS/.test(key)) return 'appsAndReleases';
  if (/QUOTATION|INTAKE|DOCUMENT|LIBRARY/.test(key)) return 'webAndQuotations';
  if (/APPROV|REVIEW/.test(key) || category === 'APPROVAL') return 'approvals';
  if (/COMPANY|SETTINGS/.test(key)) return 'companyUpdates';
  return 'approvals';
}

export async function pushNotification({
  recipientRoles = ['FOUNDER'],
  recipientUserIds = [],
  division = 'ALL',
  category = 'STATUS',
  type,
  title,
  message,
  link = '',
  sendEmail = true,
  emailPriority = null,
}) {
  const cleanUsers = Array.from(new Set((recipientUserIds || []).filter(Boolean)));

  const doc = await Notification.create({
    _id: uid('ntf'),
    recipientRoles,
    recipientUserIds: cleanUsers,
    division,
    category,
    type,
    title,
    message,
    link,
    isRead: false,
    readByUserIds: [],
    createdAt: new Date().toISOString(),
  });

  if (sendEmail) {
    const dispatchEmailTask = async () => {
      try {
        const cfg = await getEffectiveEmailConfig();
        const prefKey = resolveAlertPreferenceKey(type, category);
        if (cfg.enabled && cfg.portalAlerts?.[prefKey] !== false) {
          const activeUsers = await User.find({
            status: { $nin: ['SUSPENDED', 'INACTIVE'] },
          })
            .select('_id email role division assignedDivisions')
            .lean();

          const targetEmails = activeUsers
            .filter((u) => {
              if (!u.email) return false;
              const userIdMatch = cleanUsers.includes(String(u._id));
              const roleMatch =
                Array.isArray(recipientRoles) &&
                recipientRoles.includes(u.role) &&
                canAccessDivision(u, division);
              return userIdMatch || roleMatch;
            })
            .map((u) => u.email);

          if (targetEmails.length > 0) {
            const priority =
              emailPriority ||
              (/SECURITY|REJECT|DENIED|HOLD|FAILED/.test(String(type || '').toUpperCase())
                ? 'HIGH'
                : 'NORMAL');

            await sendPortalEmail({
              to: targetEmails,
              subject: `[STACKYR] ${title}`,
              headline: title,
              badgeText: category || 'PORTAL ALERT',
              templateKey: type || 'PORTAL_NOTIFICATION',
              category,
              priority,
              bodyText: message,
              highlights: [
                { label: 'Event Type', value: type || category },
                { label: 'Division Scope', value: division || 'ALL' },
                { label: 'Timestamp', value: new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC' },
              ],
              ctaLabel: link ? 'View Details in Portal' : 'Open STACKYR OS',
              ctaPath: link || '/notifications',
              metadataSummary: `Portal notification ${type} (${division})`,
            });
          }
        }
      } catch {
        // Never block business transactions due to email transport issues
      }
    };

    if (env.isTest) {
      await dispatchEmailTask();
    } else if (env.isVercel) {
      try {
        waitUntil(dispatchEmailTask());
      } catch {
        void dispatchEmailTask();
      }
    } else {
      void dispatchEmailTask();
    }
  }

  return doc.toJSON();
}
