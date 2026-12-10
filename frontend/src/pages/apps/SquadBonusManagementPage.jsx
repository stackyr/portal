import React, { useState } from 'react';
import { Award, CheckCircle2, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, formatINR } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import DataTable from '../../components/tables/DataTable';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function SquadBonusManagementPage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const canConfigure = hasPermission(user, PERMISSIONS.BONUS_CONFIGURE);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const isFetching = useFetchLoading([], 240, false);
  const [generatingBonus, wrapGenerateBonus] = useAsyncSubmit();
  const [form, setForm] = useState({
    appId: db.apps[0]?.id || '',
    month: 'November',
    year: 2026,
    minMarginThresholdINR: 10000,
    bonusType: 'PERCENT',
    bonusValue: 20,
  });

  const handleGenerate = async (e) => {
    e.preventDefault();
    try {
      const rec = await runAction(service.generateSquadBonusToPayroll, user, form);
      toast.success('Squad Bonus Attached', `Pool ${formatINR(rec.totalPoolINR)} attached to HR Payroll Draft.`);
    } catch (err) {
      toast.error('Bonus Blocked', err.message);
    }
  };

  const rows = db.appBonuses.map((b) => {
    const app = db.apps.find((a) => a.id === b.appId);
    return { ...b, appName: app?.name || b.appId };
  });

  const columns = [
    { key: 'appName', label: 'Application', sortable: true },
    { key: 'month', label: 'Period', render: (r) => `${r.month} ${r.year}` },
    { key: 'qualifyingMarginINR', label: 'Qualifying Margin', render: (r) => formatINR(r.qualifyingMarginINR) },
    { key: 'bonusRuleLabel', label: 'Rule Applied' },
    { key: 'totalPoolINR', label: 'Total Pool', render: (r) => <span className="font-bold text-emerald-400">{formatINR(r.totalPoolINR)}</span> },
    { key: 'perMemberINR', label: 'Per Member', render: (r) => formatINR(r.perMemberINR) },
    { key: 'status', label: 'Status', render: (r) => <Badge tone="emerald">{r.status}</Badge> },
    { key: 'createdAt', label: 'Date', render: (r) => formatDate(r.createdAt) },
    ...(canConfigure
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
                  title="Delete Bonus Record"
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
        title="App Squad Revenue Bonus Engine"
        subtitle="Configure margin-sharing rules and attach verified squad bonuses to HR payroll drafts"
        badge="ANTI-DOUBLE-COUNT GUARDED"
      />

      {canConfigure && (
        <LiquidGlassCard>
          <form onSubmit={wrapGenerateBonus(handleGenerate)} className="space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Award className="w-4 h-4 text-[var(--accent-primary)]" /> Calculate & Attach Squad Bonus
            </h3>
            <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
              <GlassSelect label="Application" value={form.appId} onChange={(e) => setForm({ ...form, appId: e.target.value })}>
                {db.apps.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </GlassSelect>
              <GlassSelect label="Month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })}>
                {['October', 'November', 'December'].map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </GlassSelect>
              <GlassInput
                label="Min Margin Threshold (₹)"
                type="number"
                value={form.minMarginThresholdINR}
                onChange={(e) => setForm({ ...form, minMarginThresholdINR: Number(e.target.value) })}
              />
              <GlassSelect label="Bonus Type" value={form.bonusType} onChange={(e) => setForm({ ...form, bonusType: e.target.value })}>
                <option value="PERCENT">% of Net Margin</option>
                <option value="FLAT">Flat Pool (₹)</option>
              </GlassSelect>
              <GlassInput
                label={form.bonusType === 'PERCENT' ? 'Share (%)' : 'Flat Pool (₹)'}
                type="number"
                value={form.bonusValue}
                onChange={(e) => setForm({ ...form, bonusValue: Number(e.target.value) })}
              />
              <WaterPillButton type="submit" className="w-full" loading={generatingBonus}>
                <CheckCircle2 className="w-4 h-4" /> Generate Bonus
              </WaterPillButton>
            </div>
          </form>
        </LiquidGlassCard>
      )}

      <DataTable loading={isFetching} columns={columns} data={rows} searchableKeys={['appName', 'month', 'bonusRuleLabel']} />
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Squad Bonus"
        message={`Delete bonus pool record for ${deleteTarget?.appName || ''} (${deleteTarget?.month || ''} ${deleteTarget?.year || ''})?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteAppBonus, user, deleteTarget.id);
            toast.success('Bonus Deleted', `${deleteTarget.appName} (${deleteTarget.month})`);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
