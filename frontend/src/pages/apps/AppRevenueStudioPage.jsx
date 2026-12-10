import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2, TrendingUp } from 'lucide-react';
import {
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
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { calculateAppMargin, formatINR } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import DataTable from '../../components/tables/DataTable';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import { ChartCardSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function AppRevenueStudioPage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { activeTheme, prefs } = useTheme();
  const { toast } = useToast();

  const [appFilter, setAppFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const canDeleteRev = hasPermission(user, PERMISSIONS.APP_MANAGE);
  const isFetching = useFetchLoading([appFilter], 250, false);
  const [savingRev, wrapSaveRev] = useAsyncSubmit();

  const [form, setForm] = useState({
    appId: db.apps[0]?.id || '',
    month: 'December',
    year: 2026,
    admobINR: 35000,
    iapINR: 22000,
    otherRevenueINR: 0,
    platformFeeRatePercent: db.companySettings?.appFeeDefaults?.iapServiceFeePercent ?? 15,
    adSpendINR: 8000,
    operationalCostINR: 3500,
    squadCostINR: 10000,
  });

  useEffect(() => {
    if (!form.appId && db.apps?.length > 0) {
      setForm((prev) => ({ ...prev, appId: db.apps[0].id }));
    }
  }, [db.apps, form.appId]);

  const rows = useMemo(() => {
    return (db.appRevenues || [])
      .filter((r) => appFilter === 'ALL' || r.appId === appFilter)
      .map((r) => {
        const app = db.apps.find((a) => a.id === r.appId);
        const calc = calculateAppMargin(r);
        return {
          ...r,
          appName: app?.name || r.appId,
          ...calc,
        };
      });
  }, [db.appRevenues, db.apps, appFilter]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.rev += r.totalRevenue;
        acc.exp += r.totalExpenses;
        acc.margin += r.netMarginINR;
        return acc;
      },
      { rev: 0, exp: 0, margin: 0 }
    );
  }, [rows]);

  const avgMarginPercent = totals.rev > 0 ? ((totals.margin / totals.rev) * 100).toFixed(1) : '0.0';

  const chartData = useMemo(() => {
    return rows.map((r) => ({
      label: `${r.appName.split(' ')[0]} (${r.month.slice(0, 3)})`,
      Revenue: r.totalRevenue,
      Expenses: r.totalExpenses,
      NetMargin: r.netMarginINR,
    }));
  }, [rows]);

  const accentPrimary = prefs.accentColor || activeTheme.accentPrimary || '#22D3EE';
  const accentEmerald = activeTheme.accentEmerald || '#34D399';
  const accentSecondary = activeTheme.accentSecondary || '#6366F1';

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.appId) {
      toast.error('Application Required', 'Register an application first before logging revenue.');
      return;
    }
    try {
      await runAction(service.saveAppRevenueRecord, user, form);
      toast.success('Revenue Record Saved', `Logged ${form.month} ${form.year} financial sheet.`);
      setModalOpen(false);
    } catch (err) {
      toast.error('Failed to Save Revenue', err?.message || 'Unable to log revenue record.');
    }
  };

  const columns = [
    { key: 'appName', label: 'Application', sortable: true },
    { key: 'month', label: 'Period', render: (r) => `${r.month} ${r.year}` },
    { key: 'admobINR', label: 'AdMob', render: (r) => formatINR(r.admobINR) },
    { key: 'iapINR', label: 'Play IAP', render: (r) => formatINR(r.iapINR) },
    { key: 'totalRevenue', label: 'Gross Revenue', sortable: true, render: (r) => formatINR(r.totalRevenue) },
    { key: 'platformFeesINR', label: 'Play Fees', render: (r) => `${formatINR(r.platformFeesINR)} (${r.platformFeeRatePercent}%)` },
    { key: 'totalExpenses', label: 'Total Expenses', render: (r) => formatINR(r.totalExpenses) },
    {
      key: 'netMarginINR',
      label: 'Net Margin',
      sortable: true,
      render: (r) => (
        <span className={`font-bold ${r.netMarginINR >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
          {formatINR(r.netMarginINR)} ({r.marginPercent}%)
        </span>
      ),
    },
    ...(canDeleteRev
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div onClick={(e) => e.stopPropagation()}>
                <WaterPillButton
                  size="sm"
                  variant="danger"
                  onClick={() => setDeleteTarget(r)}
                  title="Delete Financial Record"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </WaterPillButton>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="App Revenue & Net Margin Studio"
        subtitle="Track AdMob, Google Play IAP, configurable platform fees, UA spend, and net squad margins"
        badge={`${avgMarginPercent}% AVG MARGIN`}
        actions={
          <WaterPillButton onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Log Monthly Revenue
          </WaterPillButton>
        }
      />

      <div className="grid sm:grid-cols-3 gap-4">
        <StatCard loading={isFetching} label="Gross Revenue" value={formatINR(totals.rev)} icon={TrendingUp} />
        <StatCard loading={isFetching} label="Total Expenses & Fees" value={formatINR(totals.exp)} icon={TrendingUp} />
        <StatCard loading={isFetching} label="Net Margin" value={formatINR(totals.margin)} trend={`${avgMarginPercent}%`} icon={TrendingUp} />
      </div>

      {isFetching ? (
        <ChartCardSkeleton />
      ) : (
        <LiquidGlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold">App-Wise Revenue vs Net Margin</h3>
          <GlassSelect value={appFilter} onChange={(e) => setAppFilter(e.target.value)} className="w-52">
            <option value="ALL">All Applications</option>
            {db.apps.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </GlassSelect>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
              <XAxis dataKey="label" stroke="var(--text-secondary)" fontSize={12} />
              <YAxis stroke="var(--text-secondary)" fontSize={11} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
              <Tooltip
                cursor={{ fill: 'rgba(255, 255, 255, 0.05)' }}
                contentStyle={{
                  backgroundColor: 'var(--surface-elevated)',
                  borderColor: 'var(--border-primary)',
                  borderRadius: '16px',
                  color: 'var(--text-primary)',
                }}
                formatter={(v) => formatINR(v)}
              />
              <Legend />
              <Bar dataKey="Revenue" fill={accentPrimary} radius={[8, 8, 0, 0]} maxBarSize={44} />
              <Bar dataKey="Expenses" fill={accentSecondary} radius={[8, 8, 0, 0]} maxBarSize={44} />
              <Bar dataKey="NetMargin" fill={accentEmerald} radius={[8, 8, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        </LiquidGlassCard>
      )}

      <DataTable loading={isFetching} columns={columns} data={rows} searchableKeys={['appName', 'month']} searchPlaceholder="Search app or month..." />

      <GlassModal open={modalOpen} onClose={() => setModalOpen(false)} title="Log Monthly App Revenue & Expenses">
        <form onSubmit={wrapSaveRev(handleSave)} className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <GlassSelect label="App" value={form.appId} onChange={(e) => setForm({ ...form, appId: e.target.value })}>
              {db.apps.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </GlassSelect>
            <GlassSelect label="Month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })}>
              {['October', 'November', 'December', 'January'].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </GlassSelect>
            <GlassInput label="Year" type="number" value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <GlassInput label="AdMob Revenue (₹)" type="number" value={form.admobINR} onChange={(e) => setForm({ ...form, admobINR: Number(e.target.value) })} />
            <GlassInput label="Play IAP Revenue (₹)" type="number" value={form.iapINR} onChange={(e) => setForm({ ...form, iapINR: Number(e.target.value) })} />
            <GlassInput label="Other Revenue (₹)" type="number" value={form.otherRevenueINR} onChange={(e) => setForm({ ...form, otherRevenueINR: Number(e.target.value) })} />
            <GlassInput label="Play Service Fee Rate (%)" type="number" value={form.platformFeeRatePercent} onChange={(e) => setForm({ ...form, platformFeeRatePercent: Number(e.target.value) })} />
            <GlassInput label="UA / Ad Spend (₹)" type="number" value={form.adSpendINR} onChange={(e) => setForm({ ...form, adSpendINR: Number(e.target.value) })} />
            <GlassInput label="Server & API Cost (₹)" type="number" value={form.operationalCostINR} onChange={(e) => setForm({ ...form, operationalCostINR: Number(e.target.value) })} />
            <GlassInput label="App Squad Cost (₹)" type="number" value={form.squadCostINR} onChange={(e) => setForm({ ...form, squadCostINR: Number(e.target.value) })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <WaterPillButton variant="ghost" onClick={() => setModalOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={savingRev}>Save Financial Record</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete App Revenue Record"
        message={`Delete revenue record for ${deleteTarget?.appName || ''} (${deleteTarget?.month || ''} ${deleteTarget?.year || ''})?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteAppRevenueRecord, user, deleteTarget.id);
            toast.success('Revenue Record Deleted', `${deleteTarget.appName} (${deleteTarget.month})`);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
