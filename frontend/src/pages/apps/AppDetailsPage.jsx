import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Rocket, Timer, TrendingUp } from 'lucide-react';
import { useData } from '../../contexts/DataContext';
import { formatINR } from '../../utils/calculations';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import { DetailPageSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function AppDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { db } = useData();
  const isFetching = useFetchLoading([id], 240, false);

  if (isFetching) {
    return <DetailPageSkeleton showAvatar={false} />;
  }

  const app = db.apps.find((a) => a.id === id) || db.apps[0];
  if (!app) return null;
  const squad = db.workspaces.find((w) => w.id === app.workspaceId);

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/apps/studio')}
        className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to App Studio
      </button>

      <PageHeader
        title={`${app.name} (v${app.version})`}
        subtitle={`${app.packageName} • ${app.platform} • ${app.description}`}
        badge={app.playConsoleStatus}
        actions={
          <>
            <WaterPillButton variant="ghost" onClick={() => navigate('/apps/testing')}>
              <Timer className="w-4 h-4" /> Testing Tracker
            </WaterPillButton>
            <WaterPillButton onClick={() => navigate('/apps/pipeline')}>
              <Rocket className="w-4 h-4" /> Release Pipeline
            </WaterPillButton>
          </>
        }
      />

      <div className="grid md:grid-cols-3 gap-5">
        <LiquidGlassCard className="space-y-2">
          <div className="text-xs text-[var(--text-secondary)] uppercase">Release Stage</div>
          <Badge tone="cyan">{app.releaseStage}</Badge>
          <p className="text-xs text-[var(--text-secondary)] pt-2">
            Founder Production Authorization: <strong>{app.founderReleaseApproved ? 'Approved' : 'Pending'}</strong>
          </p>
        </LiquidGlassCard>

        <LiquidGlassCard className="space-y-2">
          <div className="text-xs text-[var(--text-secondary)] uppercase">Financial Snapshot</div>
          <div className="text-xl font-bold text-emerald-400">{formatINR(app.monthlyRevenueINR)} / mo</div>
          <button
            type="button"
            onClick={() => navigate('/apps/revenue')}
            className="text-xs text-[var(--accent-primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" /> Open Revenue Studio
          </button>
        </LiquidGlassCard>

        <LiquidGlassCard className="space-y-2">
          <div className="text-xs text-[var(--text-secondary)] uppercase">Assigned App Squad</div>
          <div className="text-sm font-bold">{squad?.name || 'Core Mobile Squad'}</div>
          {squad && (
            <button
              type="button"
              onClick={() => navigate(`/workspaces/${squad.id}`)}
              className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Open Squad Kanban →
            </button>
          )}
        </LiquidGlassCard>
      </div>
    </div>
  );
}
