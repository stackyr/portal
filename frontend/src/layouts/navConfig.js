import {
  Activity,
  AppWindow,
  Blocks,
  Briefcase,
  Calculator,
  CalendarCheck,
  ClipboardCheck,
  Code2,
  Cpu,
  CreditCard,
  FileCheck2,
  FileSpreadsheet,
  FolderGit2,
  Globe,
  KeyRound,
  Layers,
  LayoutDashboard,
  Mail,
  Palette,
  PlaneTakeoff,
  Rocket,
  Server,
  Settings,
  ShieldAlert,
  Smartphone,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Award,
  Bell,
  Building2,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import { canAccessApprovalsHub, canAccessDivision, hasAnyPermission, PERMISSIONS, ROLES } from '../utils/permissions';

export const NAV_SECTIONS = [
  {
    id: 'shared',
    label: 'Operating System',
    items: [
      { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
      { label: 'Approvals Hub', path: '/approvals', icon: ClipboardCheck, approvalsHub: true },
      { label: 'Employees', path: '/employees', icon: Users, permissions: [PERMISSIONS.EMPLOYEE_READ] },
      { label: 'Attendance', path: '/attendance', icon: CalendarCheck },
      { label: 'Leave Desk', path: '/leaves', icon: PlaneTakeoff },
      {
        label: 'Payroll Engine',
        path: '/payroll',
        icon: FileSpreadsheet,
        permissions: [PERMISSIONS.PAYROLL_DRAFT, PERMISSIONS.PAYROLL_APPROVE],
      },
      {
        label: 'Payout Portal',
        path: '/payouts',
        icon: Wallet,
        permissions: [PERMISSIONS.PAYOUT_DISBURSE, PERMISSIONS.PAYROLL_READ_APPROVED, PERMISSIONS.PAYSLIP_GENERATE],
      },
      {
        label: 'Team Workspaces',
        path: '/workspaces',
        icon: Layers,
        permissions: [PERMISSIONS.WORKSPACE_READ],
      },
      { label: 'Notifications', path: '/notifications', icon: Bell },
      { label: 'Email Hub', path: '/email-hub', icon: Mail, permissions: [PERMISSIONS.EMAIL_HUB_SEND] },
    ],
  },
  {
    id: 'web',
    label: 'STACKYR Web',
    division: 'WEB',
    items: [
      { label: 'Web Overview', path: '/web/dashboard', icon: Globe, roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF] },
      {
        label: 'Modular Library',
        path: '/web/library',
        icon: Blocks,
        permissions: [PERMISSIONS.LIBRARY_READ_AUTHORIZED],
      },
      {
        label: 'Backend APIs',
        path: '/web/backend-apis',
        icon: Server,
        permissions: [PERMISSIONS.LIBRARY_READ_AUTHORIZED],
      },
      {
        label: 'Project Starters',
        path: '/web/starters',
        icon: FolderGit2,
        permissions: [PERMISSIONS.LIBRARY_READ_AUTHORIZED],
      },
      {
        label: 'Client Intake',
        path: '/web/intake',
        icon: Briefcase,
        roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF],
      },
      {
        label: 'Quotation Builder',
        path: '/web/quotations',
        icon: CreditCard,
        permissions: [PERMISSIONS.QUOTATION_CREATE, PERMISSIONS.QUOTATION_APPROVE],
      },
      {
        label: 'Document Review',
        path: '/web/documents',
        icon: FileCheck2,
        roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF],
      },
      {
        label: 'Credential Vault',
        path: '/web/vault',
        icon: KeyRound,
        permissions: [PERMISSIONS.VAULT_UNLOCK],
      },
    ],
  },
  {
    id: 'apps',
    label: 'STACKYR Apps',
    division: 'APPS',
    items: [
      { label: 'Apps Overview', path: '/apps/dashboard', icon: Smartphone, roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF] },
      { label: 'App Studio', path: '/apps/studio', icon: AppWindow, roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF] },
      { label: 'Release Pipeline', path: '/apps/pipeline', icon: Rocket, roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF] },
      { label: '14-Day Testing', path: '/apps/testing', icon: Timer, roles: [ROLES.FOUNDER, ROLES.ADMIN, ROLES.STAFF] },
      {
        label: 'Revenue Studio',
        path: '/apps/revenue',
        icon: TrendingUp,
        permissions: [PERMISSIONS.REVENUE_READ],
      },
      {
        label: 'Margin Calculator',
        path: '/apps/calculator',
        icon: Calculator,
        permissions: [PERMISSIONS.REVENUE_READ],
      },
      {
        label: 'Squad Bonuses',
        path: '/apps/bonuses',
        icon: Award,
        permissions: [PERMISSIONS.BONUS_CONFIGURE, PERMISSIONS.REVENUE_READ],
      },
      {
        label: 'Keystore Vault',
        path: '/apps/vault',
        icon: ShieldAlert,
        permissions: [PERMISSIONS.VAULT_UNLOCK],
      },
      {
        label: 'Mobile Starters',
        path: '/apps/starters',
        icon: Code2,
        permissions: [PERMISSIONS.LIBRARY_READ_AUTHORIZED],
      },
    ],
  },
  {
    id: 'system',
    label: 'Personalization & Governance',
    items: [
      { label: 'Appearance & Themes', path: '/settings/appearance', icon: Palette },
      { label: 'Profile & Security', path: '/settings/profile', icon: UserCheck },
      {
        label: 'Company Settings',
        path: '/settings/company',
        icon: Settings,
        permissions: [PERMISSIONS.SETTINGS_COMPANY],
      },
      {
        label: 'Audit Logs',
        path: '/audit-logs',
        icon: Activity,
        permissions: [PERMISSIONS.AUDIT_READ],
      },
    ],
  },
  {
    id: 'policies',
    label: 'Company & Policies',
    items: [
      { label: 'About Company', path: '/about', icon: Building2 },
      { label: 'Privacy Policy', path: '/privacy-policy', icon: ShieldCheck },
      { label: 'Terms & Conditions', path: '/terms', icon: Scale },
      { label: 'Staff Discipline', path: '/staff-discipline', icon: UserCheck },
    ],
  },
];

export function getVisibleNavSections(user, activeDivision, workspaces = []) {
  if (!user) return [];
  return NAV_SECTIONS.filter((sec) => {
    if (!sec.division) return true;
    if (user.role === ROLES.FOUNDER) {
      return activeDivision === 'ALL' || activeDivision === sec.division;
    }
    if (!canAccessDivision(user, sec.division)) return false;
    if (activeDivision === 'ALL') return true;
    return activeDivision === sec.division;
  })
    .map((sec) => ({
      ...sec,
      items: sec.items.filter((item) => {
        if (item.approvalsHub) return canAccessApprovalsHub(user, workspaces);
        if (user.role === ROLES.FOUNDER) return true;
        if (item.roles && !item.roles.includes(user.role)) return false;
        if (item.permissions && !hasAnyPermission(user, item.permissions)) return false;
        return true;
      }),
    }))
    .filter((sec) => sec.items.length > 0);
}
