import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, Eye, ShieldAlert, Trash2, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { downloadLibrarySource } from '../../utils/codeDownload';
import { hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import PageHeader from '../../components/shared/PageHeader';
import LibraryFolderExplorer from '../../components/shared/LibraryFolderExplorer';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import { GlassInput } from '../../components/forms/FormControls';
import { DetailPageSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function ComponentPreview() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();
  const [annualBilling, setAnnualBilling] = useState(true);
  const [reviewComment, setReviewComment] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const isFetching = useFetchLoading([id], 260, false);

  if (isFetching) {
    return <DetailPageSkeleton showAvatar={false} />;
  }

  const item = db.libraryItems.find((i) => i.id === id);
  if (!item) {
    return (
      <LiquidGlassCard className="p-8 text-center">
        <p className="text-sm">Module not found.</p>
      </LiquidGlassCard>
    );
  }

  const author = db.users.find((u) => u.id === item.authorId);
  const canPublish = hasPermission(user, PERMISSIONS.LIBRARY_PUBLISH);
  const canDelete =
    user?.role === ROLES.FOUNDER ||
    user?.role === ROLES.ADMIN ||
    hasPermission(user, PERMISSIONS.LIBRARY_MANAGE) ||
    item.authorId === user?.id;

  const handleDownload = async () => {
    await downloadLibrarySource(item);
    toast.success(
      'Download Started',
      item.zipPackage?.fileName ? `Downloaded ${item.zipPackage.fileName}` : `Packaged ${item.title} (.zip)`
    );
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/web/library')}
        className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Modular Library
      </button>

      <PageHeader
        title={item.title}
        subtitle={`${item.description} • Author: ${author?.name || 'STACKYR Core'}`}
        badge={`${item.category} • ${item.version}`}
        actions={
          <>
            <WaterPillButton onClick={handleDownload}>
              <Download className="w-4 h-4" />
              {item.packageMode === 'ZIP_PACKAGE' ? 'Download Package' : 'Download ZIP'}
            </WaterPillButton>
            {canPublish && item.isPublished && (
              <WaterPillButton
                variant="ghost"
                onClick={async () => {
                  await runAction(service.togglePublishLibraryItem, user, item.id, false);
                  toast.info('Unpublished', item.title);
                }}
              >
                Unpublish
              </WaterPillButton>
            )}
            {canDelete && (
              <WaterPillButton variant="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="w-4 h-4" /> Delete Module
              </WaterPillButton>
            )}
          </>
        }
      />

      {/* Approval Status Banner */}
      {!item.isPublished && (
        <LiquidGlassCard className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-amber-400/35">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold flex items-center gap-2">
                Status: {item.approvalStatus || 'PENDING_APPROVAL'}
                <Badge tone={item.approvalStatus === 'REJECTED' ? 'red' : 'amber'}>
                  {item.approvalStatus || 'PENDING_APPROVAL'}
                </Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {item.reviewComment
                  ? `Reviewer note: ${item.reviewComment}`
                  : 'Submitted for Founder approval. Only visible to the author, Admin, and Founder until approved.'}
              </p>
            </div>
          </div>

          {canPublish && (
            <div className="flex flex-wrap items-center gap-2">
              <GlassInput
                className="w-56"
                placeholder="Optional review note..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
              <WaterPillButton
                size="sm"
                variant="danger"
                onClick={async () => {
                  await runAction(service.reviewLibraryItem, user, item.id, 'REJECTED', reviewComment || 'Needs revision');
                  toast.info('Submission Rejected', item.title);
                }}
              >
                <XCircle className="w-4 h-4" /> Reject
              </WaterPillButton>
              <WaterPillButton
                size="sm"
                variant="emerald"
                onClick={async () => {
                  await runAction(service.reviewLibraryItem, user, item.id, 'APPROVED', reviewComment || 'Approved for library');
                  toast.success('Approved & Published', `${item.title} is now live.`);
                }}
              >
                <CheckCircle2 className="w-4 h-4" /> Approve & Publish
              </WaterPillButton>
            </div>
          )}
        </LiquidGlassCard>
      )}

      {/* Live Interactive Component Preview */}
      {item.category === 'FRONTEND_UI' && item.packageMode !== 'ZIP_PACKAGE' && (
        <LiquidGlassCard className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--accent-primary)]" /> Live Interactive UI Preview
            </h3>
            {item.previewType === 'pricing' && (
              <button
                type="button"
                onClick={() => setAnnualBilling((b) => !b)}
                className="text-xs px-3 py-1 rounded-full bg-[var(--surface-secondary)] border border-[var(--border-primary)] cursor-pointer"
              >
                Billing: {annualBilling ? 'Annual (20% Off)' : 'Monthly'}
              </button>
            )}
          </div>

          {item.previewType === 'pricing' ? (
            <div className="grid sm:grid-cols-3 gap-4">
              {[
                { tier: 'Starter', price: annualBilling ? 3999 : 4999, feats: ['5 Workspaces', 'Standard Glass UI', 'Email Support'] },
                { tier: 'Growth', price: annualBilling ? 9999 : 12499, feats: ['Unlimited Squads', 'Razorpay + R2 Kit', 'Priority SLA'] },
                { tier: 'Enterprise', price: annualBilling ? 24999 : 29999, feats: ['Custom Themes', 'Dedicated Vault', '24/7 Architect'] },
              ].map((p) => (
                <div key={p.tier} className="liquid-glass p-5 flex flex-col justify-between">
                  <div>
                    <span className="text-xs uppercase tracking-widest text-[var(--accent-primary)]">{p.tier}</span>
                    <div className="text-2xl font-bold mt-1">₹{p.price.toLocaleString('en-IN')}/mo</div>
                    <ul className="mt-3 space-y-1.5 text-xs text-[var(--text-secondary)]">
                      {p.feats.map((f) => (
                        <li key={f}>✓ {f}</li>
                      ))}
                    </ul>
                  </div>
                  <WaterPillButton size="sm" className="mt-4 w-full" onClick={() => toast.info('Preview Interaction', `Selected ${p.tier} plan`)}>
                    Select {p.tier}
                  </WaterPillButton>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="liquid-glass p-4">
                <p className="text-xs text-[var(--text-secondary)] uppercase">Monthly Recurring</p>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-2xl font-bold">₹4,82,000</span>
                  <Badge tone="emerald">+21.4%</Badge>
                </div>
              </div>
              <div className="liquid-glass p-4">
                <p className="text-xs text-[var(--text-secondary)] uppercase">Active Users</p>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-2xl font-bold">14,920</span>
                  <Badge tone="cyan">+9.2%</Badge>
                </div>
              </div>
              <div className="liquid-glass p-4">
                <p className="text-xs text-[var(--text-secondary)] uppercase">Latency p95</p>
                <div className="flex items-baseline justify-between mt-2">
                  <span className="text-2xl font-bold">24 ms</span>
                  <Badge tone="indigo">Optimal</Badge>
                </div>
              </div>
            </div>
          )}
        </LiquidGlassCard>
      )}

      {/* Folder & File Explorer OR Download-Only Package */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 min-w-0">
          <LibraryFolderExplorer item={item} />
        </div>

        <LiquidGlassCard className="lg:col-span-4 space-y-4">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">Dependencies</h4>
            <div className="flex flex-wrap gap-1.5">
              {(item.dependencies || []).map((dep) => (
                <Badge key={dep} tone="cyan">{dep}</Badge>
              ))}
              {(!item.dependencies || item.dependencies.length === 0) && (
                <span className="text-xs text-[var(--text-secondary)]">None specified</span>
              )}
            </div>
          </div>

          {item.envTemplate && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">Environment Template</h4>
              <pre className="p-3 rounded-xl bg-black/35 border border-[var(--border-primary)] text-[11px] font-mono overflow-x-auto glass-scroll">
                {item.envTemplate}
              </pre>
            </div>
          )}

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1">Documentation</h4>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.documentation || 'See README inside package.'}</p>
          </div>

          <div className="pt-3 border-t border-[var(--border-primary)]">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">Version History</h4>
            <ul className="space-y-1 text-xs text-[var(--text-secondary)]">
              {(item.versions || []).map((v) => (
                <li key={v}>• {v}</li>
              ))}
            </ul>
          </div>
        </LiquidGlassCard>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Library Module"
        message={`Delete "${item.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await runAction(service.deleteLibraryItem, user, item.id);
            toast.success('Module Deleted', item.title);
            navigate('/web/library');
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
