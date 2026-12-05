import React, { useState } from 'react';
import { ArrowRight, CheckSquare, ShieldCheck, Square } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import { GlassSelect } from '../../components/forms/FormControls';
import { useFetchLoading } from '../../hooks/useFetchLoading';

const STAGES = ['IDEATION_ASO', 'DEVELOPMENT', 'CLOSED_TESTING', 'PLAY_REVIEW', 'LIVE'];

export default function ReleasePipelinePage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const [selectedAppId, setSelectedAppId] = useState(db.apps[0]?.id || '');
  const isFetching = useFetchLoading([selectedAppId], 240, false);
  const app = db.apps.find((a) => a.id === selectedAppId) || db.apps[0];
  const canApproveRelease = hasPermission(user, PERMISSIONS.RELEASE_APPROVE);

  if (!app) return null;

  const currentIdx = STAGES.indexOf(app.releaseStage);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Play Store Release Pipeline"
        subtitle="Stage checklists & Founder-gated production release authorization"
        badge={app.playConsoleStatus}
        actions={
          <GlassSelect value={app.id} onChange={(e) => setSelectedAppId(e.target.value)} className="w-56">
            {db.apps.map((a) => (
              <option key={a.id} value={a.id}>{a.name} (v{a.version})</option>
            ))}
          </GlassSelect>
        }
      />

      {/* Pipeline Stepper */}
      <LiquidGlassCard className="overflow-x-auto" loading={isFetching} skeletonLines={2}>
        <div className="flex items-center justify-between gap-2 min-w-[640px]">
          {STAGES.map((stage, idx) => {
            const reached = idx <= currentIdx;
            const current = idx === currentIdx;
            return (
              <React.Fragment key={stage}>
                <div
                  className={`flex-1 p-3.5 rounded-2xl border text-center transition ${
                    current
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18'
                      : reached
                      ? 'border-emerald-400/40 bg-emerald-500/10'
                      : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] opacity-60'
                  }`}
                >
                  <div className="text-[10px] font-mono text-[var(--text-secondary)]">STAGE 0{idx + 1}</div>
                  <div className="text-xs font-bold mt-0.5">{stage}</div>
                </div>
                {idx < STAGES.length - 1 && <ArrowRight className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />}
              </React.Fragment>
            );
          })}
        </div>
      </LiquidGlassCard>

      {/* Founder Authorization Banner */}
      <LiquidGlassCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4" loading={isFetching} skeletonLines={2}>
        <div className="flex items-center gap-3">
          <ShieldCheck className={`w-6 h-6 ${app.founderReleaseApproved ? 'text-emerald-400' : 'text-amber-400'}`} />
          <div>
            <div className="text-sm font-bold">
              Production Release Authorization: {app.founderReleaseApproved ? 'Authorized by Founder' : 'Pending Founder Sign-Off'}
            </div>
            <div className="text-xs text-[var(--text-secondary)]">
              Releases cannot be marked LIVE without explicit Founder authorization and Play Console verification.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canApproveRelease && !app.founderReleaseApproved && (
            <WaterPillButton
              variant="emerald"
              onClick={async () => {
                await runAction(service.approveAppProductionRelease, user, app.id);
                toast.success('Production Release Authorized', `${app.name} approved for Play Store release.`);
              }}
            >
              Authorize Production Release
            </WaterPillButton>
          )}
          {currentIdx < STAGES.length - 1 && (
            <WaterPillButton
              onClick={async () => {
                const nextStage = STAGES[currentIdx + 1];
                try {
                  await runAction(service.advanceAppReleaseStage, user, app.id, nextStage);
                  toast.success('Stage Advanced', `${app.name} moved to ${nextStage}.`);
                } catch (err) {
                  toast.error('Release Gate Blocked', err.message);
                }
              }}
            >
              Advance to {STAGES[currentIdx + 1]}
            </WaterPillButton>
          )}
        </div>
      </LiquidGlassCard>

      {/* Stage Checklists */}
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {STAGES.map((stage) => {
          const items = app.checklists?.[stage] || [];
          return (
            <LiquidGlassCard key={stage} className="space-y-3" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider">{stage}</span>
                <Badge tone="cyan">{items.filter((i) => i.done).length}/{items.length}</Badge>
              </div>
              <div className="space-y-2">
                {items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={async () => {
                      await runAction(service.toggleChecklistItem, user, app.id, stage, item.id);
                    }}
                    className="w-full flex items-start gap-2.5 p-2.5 rounded-xl bg-[var(--surface-secondary)] hover:bg-white/10 text-left text-xs transition cursor-pointer"
                  >
                    {item.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
                    )}
                    <span className={item.done ? 'line-through text-[var(--text-secondary)]' : ''}>{item.label}</span>
                  </button>
                ))}
              </div>
            </LiquidGlassCard>
          );
        })}
      </div>
    </div>
  );
}
