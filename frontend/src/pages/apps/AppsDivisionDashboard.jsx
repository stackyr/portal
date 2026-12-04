import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppWindow, Award, Rocket, ShieldAlert, Smartphone, Timer, TrendingUp } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { calculateAppMargin, formatINR } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function AppsDivisionDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db } = useData();
  const isFetching = useFetchLoading([], 250, false);

  const totalRev = db.appRevenues.reduce((s, r) => s + calculateAppMargin(r).totalRevenue, 0);
  const totalMargin = db.appRevenues.reduce((s, r) => s + calculateAppMargin(r).netMarginINR, 0);
  const testingCount = db.apps.filter((a) => a.releaseStage === 'CLOSED_TESTING').length;
  const liveCount = db.apps.filter((a) => a.releaseStage === 'LIVE').length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="STACKYR Apps Studio"
        subtitle="Internal mobile app publishing, 14-day Play Console testing, AdMob/IAP margins & squad bonuses"
        badge="DIVISION B — APPS"
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard loading={isFetching} label="Registered Apps" value={db.apps.length} sub={`${liveCount} live on Play Store`} icon={Smartphone} onClick={() => navigate('/apps/studio')} />
        <StatCard loading={isFetching} label="In Closed Testing" value={testingCount} sub="14-day track active" icon={Timer} onClick={() => navigate('/apps/testing')} />
        <StatCard loading={isFetching} label="Cumulative App Revenue" value={formatINR(totalRev, { compact: true })} sub="AdMob + IAP" icon={TrendingUp} onClick={() => navigate('/apps/revenue')} />
        <StatCard loading={isFetching} label="Cumulative Net Margin" value={formatINR(totalMargin, { compact: true })} sub="After fees & squad cost" icon={Award} onClick={() => navigate('/apps/bonuses')} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <LiquidGlassCard className="space-y-3" loading={isFetching} skeletonLines={5}>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">Mobile Application Portfolio</h3>
            <button type="button" onClick={() => navigate('/apps/studio')} className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer">
              Open Studio →
            </button>
          </div>
          <div className="space-y-2.5">
            {db.apps.map((app) => (
              <div
                key={app.id}
                onClick={() => navigate(`/apps/studio/${app.id}`)}
                className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] cursor-pointer flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm">{app.name} <span className="text-xs font-mono text-[var(--text-secondary)]">v{app.version}</span></div>
                  <div className="text-xs text-[var(--text-secondary)]">{app.packageName} • {app.platform}</div>
                </div>
                <Badge>{app.releaseStage}</Badge>
              </div>
            ))}
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard className="space-y-3" loading={isFetching} skeletonLines={5}>
          <h3 className="text-base font-bold">Studio Modules</h3>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {[
              { label: 'App Management Studio', path: '/apps/studio', icon: AppWindow },
              { label: 'Release Pipeline', path: '/apps/pipeline', icon: Rocket },
              { label: '14-Day Closed Testing', path: '/apps/testing', icon: Timer },
              { label: 'Revenue & Margin Studio', path: '/apps/revenue', icon: TrendingUp },
              { label: 'What-If Margin Calculator', path: '/apps/calculator' },
              { label: 'Squad Revenue Bonuses', path: '/apps/bonuses' },
              { label: 'Mobile Starter Kits', path: '/apps/starters' },
              ...(hasPermission(user, PERMISSIONS.VAULT_UNLOCK)
                ? [{ label: 'Keystore & AdMob Vault', path: '/apps/vault', icon: ShieldAlert }]
                : []),
            ].map((item) => (
              <button
                key={item.path}
                type="button"
                onClick={() => navigate(item.path)}
                className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-left text-xs font-semibold transition cursor-pointer"
              >
                {item.label} →
              </button>
            ))}
          </div>
        </LiquidGlassCard>
      </div>
    </div>
  );
}
