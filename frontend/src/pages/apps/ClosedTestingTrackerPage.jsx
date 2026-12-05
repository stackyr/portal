import React, { useState } from 'react';
import { CheckCircle2, Clock, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput, GlassSelect, GlassTextarea } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function ClosedTestingTrackerPage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const [selectedAppId, setSelectedAppId] = useState(db.closedTesting[0]?.appId || db.apps[0]?.id || '');
  const [editingDay, setEditingDay] = useState(null);
  const [dayForm, setDayForm] = useState({ activeTesters: 14, optedInTesters: 16, note: '', status: 'COMPLETED' });
  const isFetching = useFetchLoading([selectedAppId], 240, false);
  const [savingDay, wrapSaveDay] = useAsyncSubmit();

  const policy = db.companySettings?.playConsolePolicy || {
    closedTestingRequiredDays: 14,
    requiredOptedInTesters: 12,
    policyReferenceLabel: 'Google Play Console Policy (Configurable)',
  };

  const tracker = db.closedTesting.find((t) => t.appId === selectedAppId);
  const app = db.apps.find((a) => a.id === selectedAppId);

  if (!tracker) {
    return (
      <LiquidGlassCard className="p-8 text-center">
        <p className="text-sm">No closed testing track found for this app.</p>
      </LiquidGlassCard>
    );
  }

  const completedDays = tracker.days.filter((d) => d.status === 'COMPLETED').length;
  const testersMet = tracker.optedInTesters >= policy.requiredOptedInTesters;
  const daysMet = completedDays >= policy.closedTestingRequiredDays;
  const eligibleForProduction = testersMet && daysMet;

  const handleSaveDay = async (e) => {
    e.preventDefault();
    await runAction(service.updateClosedTestingDay, user, selectedAppId, editingDay.day, dayForm);
    toast.success(`Day ${String(editingDay.day).padStart(2, '0')} Updated`, `${dayForm.activeTesters} active testers logged.`);
    setEditingDay(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="14-Day Closed Testing Tracker"
        subtitle={`${policy.policyReferenceLabel} • Target: ${policy.requiredOptedInTesters} opted-in testers for ${policy.closedTestingRequiredDays} consecutive days`}
        badge={eligibleForProduction ? 'ELIGIBLE FOR PRODUCTION' : `DAY ${completedDays} / ${policy.closedTestingRequiredDays}`}
        actions={
          <GlassSelect value={selectedAppId} onChange={(e) => setSelectedAppId(e.target.value)} className="w-56">
            {db.closedTesting.map((t) => {
              const a = db.apps.find((ap) => ap.id === t.appId);
              return (
                <option key={t.appId} value={t.appId}>
                  {a?.name || t.appId}
                </option>
              );
            })}
          </GlassSelect>
        }
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          loading={isFetching}
          label="Opted-In Testers"
          value={`${tracker.optedInTesters} / ${policy.requiredOptedInTesters}`}
          sub={testersMet ? 'Policy target met' : 'Below configured target'}
          icon={Users}
        />
        <StatCard
          loading={isFetching}
          label="Daily Active Testers"
          value={tracker.dailyActiveTesters}
          sub={`${tracker.retentionPercent}% retention`}
          icon={CheckCircle2}
        />
        <StatCard
          loading={isFetching}
          label="Testing Days Completed"
          value={`${completedDays} / ${policy.closedTestingRequiredDays}`}
          sub={`Started ${formatDate(tracker.startDate)}`}
          icon={Clock}
        />
        <StatCard
          loading={isFetching}
          label="Production Eligibility"
          value={eligibleForProduction ? 'ELIGIBLE' : 'IN PROGRESS'}
          sub={`${tracker.issuesDiscovered} issues logged`}
          icon={ShieldCheck}
        />
      </div>

      {/* 14-Day Visual Timeline */}
      <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={5}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold">{app?.name} — 14-Day Visual Testing Timeline</h3>
            <p className="text-xs text-[var(--text-secondary)]">Click any day card to log daily active testers, retention, and test notes.</p>
          </div>
          <Badge tone={eligibleForProduction ? 'emerald' : 'amber'}>
            {eligibleForProduction ? 'Ready for Play Production Application' : `${policy.closedTestingRequiredDays - completedDays} Days Remaining`}
          </Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-3">
          {tracker.days.map((d) => {
            const done = d.status === 'COMPLETED';
            return (
              <button
                key={d.day}
                type="button"
                onClick={() => {
                  setEditingDay(d);
                  setDayForm({
                    activeTesters: d.activeTesters || tracker.dailyActiveTesters || 14,
                    optedInTesters: tracker.optedInTesters,
                    note: d.note || '',
                    status: d.status,
                  });
                }}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  done
                    ? 'bg-emerald-500/15 border-emerald-400/40 hover:border-emerald-300'
                    : 'bg-[var(--surface-secondary)] border-[var(--border-primary)] hover:border-[var(--accent-primary)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold font-mono">Day {String(d.day).padStart(2, '0')}</span>
                  <span className={`w-2 h-2 rounded-full ${done ? 'bg-emerald-400' : 'bg-amber-400/60'}`} />
                </div>
                <div className="text-[11px] font-semibold mt-2 text-[var(--text-primary)]">{d.status}</div>
                <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                  {done ? `${d.activeTesters} active` : 'Tap to log'}
                </div>
              </button>
            );
          })}
        </div>
      </LiquidGlassCard>

      <GlassModal
        open={Boolean(editingDay)}
        onClose={() => setEditingDay(null)}
        title={`Log Day ${String(editingDay?.day || 0).padStart(2, '0')} Testing Record`}
        maxWidth="max-w-md"
      >
        <form onSubmit={wrapSaveDay(handleSaveDay)} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <GlassInput
              label="Total Opted-In Testers"
              type="number"
              min={0}
              value={dayForm.optedInTesters}
              onChange={(e) => setDayForm({ ...dayForm, optedInTesters: Number(e.target.value) })}
            />
            <GlassInput
              label="Daily Active Testers"
              type="number"
              min={0}
              value={dayForm.activeTesters}
              onChange={(e) => setDayForm({ ...dayForm, activeTesters: Number(e.target.value) })}
            />
          </div>
          <GlassSelect label="Day Status" value={dayForm.status} onChange={(e) => setDayForm({ ...dayForm, status: e.target.value })}>
            <option value="COMPLETED">COMPLETED</option>
            <option value="PENDING">PENDING</option>
          </GlassSelect>
          <GlassTextarea label="Test Feedback & Issues" value={dayForm.note} onChange={(e) => setDayForm({ ...dayForm, note: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <WaterPillButton variant="ghost" onClick={() => setEditingDay(null)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={savingDay}>Save Day Log</WaterPillButton>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
