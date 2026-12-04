import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Blocks, Briefcase, CreditCard, FileCheck2, KeyRound } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { formatINR } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function WebDivisionDashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db } = useData();
  const isFetching = useFetchLoading([], 250, false);

  const webProjects = db.workspaces.filter((w) => w.division === 'WEB');
  const webLib = db.libraryItems.filter((l) => l.division === 'WEB');
  const webQuotes = db.quotations;
  const webDocs = db.documents;

  return (
    <div className="space-y-6">
      <PageHeader
        title="STACKYR Web Division"
        subtitle="Client web platforms, modular engineering library, quotations & document hub"
        badge="DIVISION A — WEB"
      />

      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard loading={isFetching} label="Client Web Projects" value={webProjects.length} sub="Active & draft" icon={Briefcase} onClick={() => navigate('/workspaces')} />
        <StatCard loading={isFetching} label="Reusable Modules" value={webLib.length} sub={`${webLib.filter((l) => l.isPublished).length} published`} icon={Blocks} onClick={() => navigate('/web/library')} />
        <StatCard
          loading={isFetching}
          label="Approved Quotes"
          value={formatINR(webQuotes.filter((q) => q.status === 'APPROVED').reduce((s, q) => s + q.totalINR, 0), { compact: true })}
          sub={`${webQuotes.filter((q) => q.status === 'PENDING_FOUNDER').length} awaiting approval`}
          icon={CreditCard}
          onClick={() => navigate('/web/quotations')}
        />
        <StatCard loading={isFetching} label="Client Documents" value={webDocs.length} sub={`${webDocs.filter((d) => d.status === 'UNDER_REVIEW').length} under review`} icon={FileCheck2} onClick={() => navigate('/web/documents')} />
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <LiquidGlassCard className="space-y-3" loading={isFetching} skeletonLines={5}>
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold">Active Client Platforms</h3>
            <button type="button" onClick={() => navigate('/web/intake')} className="text-xs text-[var(--accent-primary)] hover:underline cursor-pointer">
              + Client Intake
            </button>
          </div>
          <div className="space-y-2.5">
            {webProjects.map((ws) => (
              <div
                key={ws.id}
                onClick={() => navigate(`/workspaces/${ws.id}`)}
                className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] cursor-pointer flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-sm">{ws.name}</div>
                  <div className="text-xs text-[var(--text-secondary)]">{ws.clientOrAppInfo} • {ws.progressPercent}%</div>
                </div>
                <Badge tone="cyan">{ws.stage}</Badge>
              </div>
            ))}
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard className="space-y-3" loading={isFetching} skeletonLines={5}>
          <h3 className="text-base font-bold">Division Shortcuts</h3>
          <div className="grid sm:grid-cols-2 gap-2.5">
            {[
              { label: 'Modular UI Library', path: '/web/library' },
              { label: 'Backend API Vault', path: '/web/backend-apis' },
              { label: 'Full Project Starters', path: '/web/starters' },
              { label: 'Quotation Builder', path: '/web/quotations' },
              { label: 'Document Review Hub', path: '/web/documents' },
              ...(hasPermission(user, PERMISSIONS.VAULT_UNLOCK)
                ? [{ label: 'Client Credential Vault', path: '/web/vault', icon: KeyRound }]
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
