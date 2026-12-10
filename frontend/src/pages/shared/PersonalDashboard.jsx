import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowUpDown,
  Briefcase,
  CalendarCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderKanban,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
import { useTheme } from '../../contexts/ThemeContext';
import { calculateAppMargin, formatDate, formatINR } from '../../utils/calculations';
import { canAccessDivision, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import { ChartCardSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';

const WIDGET_LABELS = {
  kpis: 'Executive KPI Strip',
  revenueChart: 'Revenue vs Expenses Analytics',
  workloadChart: 'Workspace & Task Completion',
  quickActions: 'Role Quick Actions',
  recentActivity: 'Live Activity & Security Feed',
};

export default function PersonalDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db } = useData();
  const { division } = useDivision();
  const { prefs, activeTheme, toggleWidgetVisibility, moveWidgetOrder } = useTheme();
  const [customizeMode, setCustomizeMode] = useState(false);
  const isFetching = useFetchLoading([], 280);

  const accentPrimary = prefs.accentColor || activeTheme.accentPrimary || '#22D3EE';
  const accentSecondary = activeTheme.accentSecondary || '#6366F1';
  const accentEmerald = activeTheme.accentEmerald || '#34D399';

  const scopedWorkspaces = useMemo(
    () =>
      (db.workspaces || []).filter(
        (w) => canAccessDivision(user, w.division) && (division === 'ALL' || w.division === division)
      ),
    [db.workspaces, user, division]
  );

  const scopedTasks = useMemo(() => {
    const wsIds = new Set(scopedWorkspaces.map((w) => w.id));
    return (db.tasks || []).filter((t) => wsIds.has(t.workspaceId));
  }, [db.tasks, scopedWorkspaces]);

  const myTasks = useMemo(
    () => scopedTasks.filter((t) => t.assignedTo === user?.id),
    [scopedTasks, user?.id]
  );

  const payrollMetrics = useMemo(() => {
    const list = db.payrolls || [];
    return {
      awaitingApproval: list.filter((p) => p.status === 'FOUNDER_REVIEW').length,
      draftCount: list.filter((p) => p.status === 'HR_DRAFT').length,
      readyPayout: list.filter((p) => ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'].includes(p.status)),
      paidTotal: list.filter((p) => p.status === 'PAID').reduce((s, p) => s + p.netPayable, 0),
      totalMonthlyEstimate: list.reduce((s, p) => s + p.netPayable, 0),
    };
  }, [db.payrolls]);

  const financialSeries = useMemo(() => {
    const MONTH_NAMES = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const parseYearMonth = (raw) => {
      const str = String(raw || '').trim();
      const isoPrefix = str.match(/^(\d{4})-(\d{2})/);
      if (isoPrefix) {
        return { year: Number(isoPrefix[1]), monthIndex: Number(isoPrefix[2]) - 1 };
      }
      const d = new Date(str);
      if (Number.isNaN(d.getTime())) return null;
      return { year: d.getFullYear(), monthIndex: d.getMonth() };
    };

    const now = new Date();
    const trailingMonths = Array.from({ length: 5 }, (_, idx) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (4 - idx), 1);
      return {
        monthName: MONTH_NAMES[d.getMonth()],
        monthIndex: d.getMonth(),
        year: d.getFullYear(),
      };
    });

    return trailingMonths.map(({ monthName, monthIndex, year }) => {
      const appRecords = (db.appRevenues || []).filter(
        (r) => r.month === monthName && (!r.year || Number(r.year) === year)
      );
      const rawAppRev = appRecords.reduce((s, r) => s + calculateAppMargin(r).totalRevenue, 0);
      const rawAppExp = appRecords.reduce((s, r) => s + calculateAppMargin(r).totalExpenses, 0);

      const webRev =
        division === 'APPS'
          ? 0
          : (db.quotations || [])
              .filter((q) => {
                if (q.status !== 'APPROVED') return false;
                const ym = parseYearMonth(q.approvedAt || q.createdAt);
                return Boolean(ym && ym.monthIndex === monthIndex && ym.year === year);
              })
              .reduce((s, q) => s + (Number(q.totalINR) || 0), 0);

      const payrollExp = (db.payrolls || [])
        .filter(
          (p) =>
            p.status === 'PAID' &&
            p.month === monthName &&
            Number(p.year) === year &&
            (division === 'ALL' || p.division === division || p.division === 'ALL')
        )
        .reduce((s, p) => s + (Number(p.netPayable) || 0), 0);

      const appRev = division === 'WEB' ? 0 : rawAppRev;
      const appExp = division === 'WEB' ? 0 : rawAppExp;
      const totalRev = appRev + webRev;
      const totalExp = appExp + payrollExp;
      return {
        month: monthName.slice(0, 3),
        Revenue: totalRev,
        Expenses: totalExp,
        Margin: totalRev - totalExp,
        appRev,
        webRev,
      };
    });
  }, [db.appRevenues, db.quotations, db.payrolls, division]);

  const divisionComparisonSeries = useMemo(
    () =>
      scopedWorkspaces.map((w) => ({
        name: w.name.split(' ').slice(0, 2).join(' '),
        Progress: w.progressPercent,
      })),
    [scopedWorkspaces]
  );

  const kpis = useMemo(() => {
    const activeEmployees = (db.users || []).filter((u) => u.status === 'ACTIVE').length;
    const activeWeb = (db.workspaces || []).filter((w) => w.division === 'WEB' && w.status !== 'COMPLETED').length;
    const activeApps = (db.apps || []).length;
    const pendingQuotes = (db.quotations || []).filter((q) => q.status === 'PENDING_FOUNDER').length;
    const pendingLeaves = (db.leaves || []).filter((l) => l.status === 'PENDING').length;

    if (user?.role === ROLES.FOUNDER) {
      const latestPoint = financialSeries[financialSeries.length - 1] || {};
      const latestRev = latestPoint.Revenue || 0;
      const latestWebRev = latestPoint.webRev || 0;
      const latestAppRev = latestPoint.appRev || 0;
      const prevRev = financialSeries[financialSeries.length - 2]?.Revenue || 0;
      const revTrend =
        prevRev > 0
          ? `${latestRev >= prevRev ? '+' : ''}${(((latestRev - prevRev) / prevRev) * 100).toFixed(1)}%`
          : undefined;
      const revSub =
        latestRev <= 0
          ? 'No revenue logged'
          : division === 'ALL'
          ? `Quotes ${formatINR(latestWebRev, { compact: true })} • Apps ${formatINR(latestAppRev, { compact: true })}`
          : division === 'WEB'
          ? 'Approved Web quotes'
          : 'AdMob & Play IAP';
      return [
        { label: 'Total Employees', value: db.users.length, sub: `${activeEmployees} active`, icon: Users, to: '/employees' },
        {
          label: division === 'APPS' ? 'Active Mobile Apps' : 'Active Web Projects',
          value: division === 'APPS' ? activeApps : activeWeb,
          sub: `${activeApps} apps • ${activeWeb} web`,
          icon: division === 'APPS' ? Smartphone : Briefcase,
          to: division === 'APPS' ? '/apps/studio' : '/workspaces',
        },
        {
          label: 'Monthly Revenue',
          value: formatINR(latestRev, { compact: true }),
          sub: revSub,
          ...(revTrend ? { trend: revTrend } : {}),
          icon: TrendingUp,
          to:
            division === 'WEB' || (division === 'ALL' && latestWebRev > 0 && latestAppRev === 0)
              ? '/web/quotations'
              : '/apps/revenue',
        },
        {
          label: 'Pending Approvals',
          value: payrollMetrics.awaitingApproval + pendingQuotes,
          sub: `${payrollMetrics.awaitingApproval} payroll • ${pendingQuotes} quotes`,
          icon: ShieldAlert,
          to: '/payroll',
        },
      ];
    }

    if (user?.role === ROLES.HR) {
      return [
        { label: 'Total Employees', value: db.users.length, sub: `${activeEmployees} active`, icon: Users, to: '/employees' },
        { label: 'Pending Leaves', value: pendingLeaves, sub: 'Awaiting HR review', icon: CalendarCheck, to: '/leaves' },
        { label: 'Payroll Drafts', value: payrollMetrics.draftCount, sub: `${payrollMetrics.awaitingApproval} in Founder review`, icon: FileSpreadsheet, to: '/payroll' },
        { label: 'Monthly Salary Pool', value: formatINR(payrollMetrics.totalMonthlyEstimate, { compact: true }), sub: 'Current cycle', icon: Wallet, to: '/payroll' },
      ];
    }

    if (user?.role === ROLES.PAYOUT) {
      const pendingDisbursement = payrollMetrics.readyPayout.reduce((s, p) => s + p.netPayable, 0);
      return [
        { label: 'Ready for Payout', value: payrollMetrics.readyPayout.length, sub: formatINR(pendingDisbursement), icon: Wallet, to: '/payouts' },
        { label: 'Disbursed Volume', value: formatINR(payrollMetrics.paidTotal, { compact: true }), sub: 'Verified UTR', icon: CheckCircle2, to: '/payouts' },
        { label: 'Completed Payments', value: (db.payrolls || []).filter((p) => p.status === 'PAID').length, sub: 'PDF payslips ready', icon: FileSpreadsheet, to: '/payouts' },
        { label: 'On-Hold / Disputed', value: (db.payrolls || []).filter((p) => p.status === 'ON_HOLD').length, sub: 'Requires review', icon: ShieldAlert, to: '/payouts' },
      ];
    }

    if (user?.role === ROLES.ADMIN) {
      const overdue = scopedTasks.filter((t) => t.status !== 'DONE' && new Date(t.dueDate) < new Date()).length;
      const pendingTasks = scopedTasks.filter((t) => t.status !== 'DONE').length;
      return [
        { label: 'Active Workspaces', value: scopedWorkspaces.length, sub: `${division} scope`, icon: FolderKanban, to: '/workspaces' },
        { label: 'Open Tasks', value: pendingTasks, sub: `${overdue} overdue`, icon: Activity, to: '/workspaces' },
        { label: 'Library Modules', value: (db.libraryItems || []).filter((l) => canAccessDivision(user, l.division)).length, sub: 'Reusable kits', icon: Briefcase, to: division === 'APPS' ? '/apps/starters' : '/web/library' },
        { label: 'Avg Completion', value: `${Math.round(scopedWorkspaces.reduce((s, w) => s + w.progressPercent, 0) / Math.max(1, scopedWorkspaces.length))}%`, sub: 'Across squads', icon: TrendingUp, to: '/workspaces' },
      ];
    }

    // STAFF
    const myPay = (db.payrolls || []).find((p) => p.staffId === user?.id);
    const myPendingLeaves = (db.leaves || []).filter((l) => l.userId === user?.id && l.status === 'PENDING').length;
    return [
      { label: 'My Assigned Tasks', value: myTasks.filter((t) => t.status !== 'DONE').length, sub: `${myTasks.filter((t) => t.status === 'DONE').length} completed`, icon: FolderKanban, to: '/workspaces' },
      { label: 'My Workspaces', value: scopedWorkspaces.filter((w) => w.memberIds.includes(user?.id)).length, sub: `${user?.division} division`, icon: Briefcase, to: '/workspaces' },
      { label: 'Latest Salary Status', value: myPay ? myPay.status : 'NO_CYCLE', sub: myPay ? formatINR(myPay.netPayable) : 'Awaiting HR', icon: Wallet, to: '/payouts' },
      { label: 'Leave Status', value: myPendingLeaves ? `${myPendingLeaves} Pending` : 'Clear', sub: 'Personal leave desk', icon: CalendarCheck, to: '/leaves' },
    ];
  }, [user, db, division, scopedWorkspaces, scopedTasks, myTasks, payrollMetrics, financialSeries]);

  const hiddenWidgets = prefs.hiddenWidgets || [];
  const widgetOrder = prefs.widgetOrder || ['kpis', 'revenueChart', 'workloadChart', 'quickActions', 'recentActivity'];

  const renderWidget = (widgetId) => {
    if (hiddenWidgets.includes(widgetId)) return null;

    if (widgetId === 'kpis') {
      return (
        <div key="kpis" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpis.map((item) => (
            <StatCard key={item.label} {...item} loading={isFetching} onClick={() => item.to && navigate(item.to)} />
          ))}
        </div>
      );
    }

    if (widgetId === 'revenueChart') {
      if (user?.role === ROLES.STAFF) return null;
      if (isFetching) {
        return <ChartCardSkeleton key="revenueChart" className="lg:col-span-7 min-w-0" />;
      }
      return (
        <LiquidGlassCard key="revenueChart" className="lg:col-span-7 min-w-0 overflow-hidden">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">Revenue, Expenses & Margin</h3>
              <p className="text-xs text-[var(--text-secondary)]">Division filter: {division} • Values in INR (₹)</p>
            </div>
            <Badge tone="cyan">Live Analytics</Badge>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={financialSeries}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accentPrimary} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={accentPrimary} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="marGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={accentEmerald} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={accentEmerald} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="month" stroke="var(--text-secondary)" fontSize={12} />
                <YAxis stroke="var(--text-secondary)" fontSize={11} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip
                  cursor={{ stroke: 'rgba(255,255,255,0.16)', strokeWidth: 1 }}
                  contentStyle={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border-primary)',
                    borderRadius: '16px',
                    color: 'var(--text-primary)',
                  }}
                  formatter={(v) => formatINR(v)}
                />
                <Legend />
                <Area type="monotone" dataKey="Revenue" stroke={accentPrimary} fill="url(#revGrad)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="Margin" stroke={accentEmerald} fill="url(#marGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="Expenses" stroke={accentSecondary} fillOpacity={0} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </LiquidGlassCard>
      );
    }

    if (widgetId === 'workloadChart') {
      if (isFetching) {
        return (
          <ChartCardSkeleton
            key="workloadChart"
            className={`${user?.role === ROLES.STAFF ? 'lg:col-span-12' : 'lg:col-span-5'} min-w-0`}
          />
        );
      }
      return (
        <LiquidGlassCard key="workloadChart" className={`${user?.role === ROLES.STAFF ? 'lg:col-span-12' : 'lg:col-span-5'} min-w-0 overflow-hidden`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">Project & Squad Completion</h3>
              <p className="text-xs text-[var(--text-secondary)]">Real-time Kanban completion progress</p>
            </div>
            <Badge tone="indigo">{scopedWorkspaces.length} Active</Badge>
          </div>
          <div className="h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={divisionComparisonSeries} barCategoryGap="24%">
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="name" stroke="var(--text-secondary)" fontSize={11} />
                <YAxis stroke="var(--text-secondary)" fontSize={11} domain={[0, 100]} />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                  contentStyle={{
                    backgroundColor: 'var(--surface-elevated)',
                    borderColor: 'var(--border-primary)',
                    borderRadius: '16px',
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar dataKey="Progress" fill={accentPrimary} radius={[10, 10, 0, 0]} maxBarSize={68} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </LiquidGlassCard>
      );
    }

    if (widgetId === 'quickActions') {
      const links = [
        { label: 'Mark Attendance', path: '/attendance', show: true },
        { label: 'Open Kanban Workspaces', path: '/workspaces', show: user?.role !== ROLES.PAYOUT },
        { label: 'Prepare Payroll Draft', path: '/payroll', show: user?.role === ROLES.HR || user?.role === ROLES.FOUNDER },
        { label: 'Disburse Approved Payouts', path: '/payouts', show: user?.role === ROLES.PAYOUT || user?.role === ROLES.FOUNDER },
        { label: 'Customize Liquid Glass Theme', path: '/settings/appearance', show: true },
        { label: '14-Day Play Testing', path: '/apps/testing', show: canAccessDivision(user, 'APPS') && user?.role !== ROLES.PAYOUT },
      ].filter((l) => l.show);

      return (
        <LiquidGlassCard key="quickActions" className="lg:col-span-5 space-y-3" loading={isFetching} skeletonLines={5}>
          <h3 className="text-base font-bold text-[var(--text-primary)]">Role Quick Actions</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {links.map((l) => (
              <button
                key={l.path}
                type="button"
                onClick={() => navigate(l.path)}
                className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-left text-xs font-semibold text-[var(--text-primary)] transition cursor-pointer"
              >
                {l.label} →
              </button>
            ))}
          </div>
        </LiquidGlassCard>
      );
    }

    if (widgetId === 'recentActivity') {
      const items =
        user?.role === ROLES.FOUNDER
          ? (db.auditLogs || []).slice(0, 5).map((a) => ({
              id: a.id,
              title: a.action,
              sub: `${a.actorName} — ${a.metadata}`,
              time: formatDate(a.timestamp, true),
            }))
          : scopedTasks.slice(0, 5).map((t) => ({
              id: t.id,
              title: t.title,
              sub: `${t.status} • Priority ${t.priority}`,
              time: `Due ${formatDate(t.dueDate)}`,
            }));

      return (
        <LiquidGlassCard key="recentActivity" className="lg:col-span-7 space-y-3" loading={isFetching} skeletonLines={6}>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {user?.role === ROLES.FOUNDER ? 'Recent Security & Governance Feed' : 'Priority Task Stream'}
            </h3>
            {user?.role === ROLES.FOUNDER && (
              <button
                type="button"
                onClick={() => navigate('/audit-logs')}
                className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
              >
                Full Audit Log
              </button>
            )}
          </div>
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{item.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] truncate">{item.sub}</p>
                </div>
                <span className="text-[11px] text-[var(--text-secondary)] shrink-0">{item.time}</span>
              </div>
            ))}
          </div>
        </LiquidGlassCard>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${user?.name?.split(' ')[0]}`}
        subtitle={`${user?.designation} • Active Division Scope: ${division}`}
        badge={`${user?.role} DASHBOARD`}
        actions={
          <WaterPillButton variant="ghost" size="sm" onClick={() => setCustomizeMode((v) => !v)}>
            <ArrowUpDown className="w-3.5 h-3.5" />
            {customizeMode ? 'Done Customizing' : 'Customize Widgets'}
          </WaterPillButton>
        }
      />

      {customizeMode && (
        <LiquidGlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Dashboard Widget Layout & Visibility</h3>
            {hiddenWidgets.length > 0 && (
              <WaterPillButton
                size="sm"
                variant="ghost"
                onClick={() => hiddenWidgets.forEach((w) => toggleWidgetVisibility(w))}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Restore All ({hiddenWidgets.length})
              </WaterPillButton>
            )}
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {widgetOrder.map((wId, idx) => {
              const hidden = hiddenWidgets.includes(wId);
              return (
                <div
                  key={wId}
                  className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex flex-col justify-between gap-2"
                >
                  <span className="text-xs font-semibold text-[var(--text-primary)]">{WIDGET_LABELS[wId] || wId}</span>
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveWidgetOrder(idx, idx - 1)}
                        className="px-2 py-1 rounded-lg bg-white/5 text-[10px] disabled:opacity-30 cursor-pointer"
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={idx === widgetOrder.length - 1}
                        onClick={() => moveWidgetOrder(idx, idx + 1)}
                        className="px-2 py-1 rounded-lg bg-white/5 text-[10px] disabled:opacity-30 cursor-pointer"
                      >
                        →
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleWidgetVisibility(wId)}
                      className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-primary)] cursor-pointer"
                    >
                      {hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {hidden ? 'Hidden' : 'Visible'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </LiquidGlassCard>
      )}

      {/* Render KPI widget full width first if present, then grid */}
      <div className="space-y-5">
        {widgetOrder.includes('kpis') && renderWidget('kpis')}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {widgetOrder.filter((w) => w !== 'kpis').map((wId) => renderWidget(wId))}
        </div>
      </div>
    </div>
  );
}
