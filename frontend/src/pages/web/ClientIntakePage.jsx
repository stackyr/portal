import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Briefcase, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput, GlassTextarea } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

const FEATURE_OPTIONS = [
  'Storefront UI',
  'Admin Dashboard',
  'Razorpay / UPI Payments',
  'JWT Auth + 2FA',
  'Cloudflare R2 Uploads',
  'GST PDF Invoicing',
  'Booking Calendar',
];

export default function ClientIntakePage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();
  const isFetching = useFetchLoading([], 240, false);
  const [submittingIntake, wrapIntakeSubmit] = useAsyncSubmit();
  const [deleteTarget, setDeleteTarget] = useState(null);
  const canDeleteIntake = user?.role === ROLES.FOUNDER || user?.role === ROLES.ADMIN || hasPermission(user, PERMISSIONS.WORKSPACE_MANAGE);

  const [form, setForm] = useState({
    clientName: '',
    email: '',
    phone: '',
    businessCategory: '',
    requirements: '',
    referenceWebsites: '',
    features: ['Storefront UI', 'Razorpay / UPI Payments'],
    deadline: new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10),
    budgetRange: '₹1,50,000 - ₹3,00,000',
  });

  const toggleFeature = (feat) => {
    setForm((prev) => ({
      ...prev,
      features: prev.features.includes(feat)
        ? prev.features.filter((f) => f !== feat)
        : [...prev.features, feat],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const { workspace } = await runAction(service.submitClientIntake, user, form);
      toast.success('Intake & Project Draft Created', `Generated "${workspace.name}" workspace draft.`);
      setForm({
        clientName: '',
        email: '',
        phone: '',
        businessCategory: '',
        requirements: '',
        referenceWebsites: '',
        features: ['Storefront UI'],
        deadline: new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10),
        budgetRange: '₹1,50,000 - ₹3,00,000',
      });
    } catch (err) {
      toast.error('Intake Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Requirement Intake"
        subtitle="Capture client discovery details and automatically generate a Web Project Draft"
        badge="STACKYR WEB"
      />

      <div className="grid lg:grid-cols-5 gap-6">
        <LiquidGlassCard className="lg:col-span-3">
          <form onSubmit={wrapIntakeSubmit(handleSubmit)} className="space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" /> New Client Onboarding Form
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <GlassInput label="Client / Brand Name" required value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
              <GlassInput label="Client Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <GlassInput label="Phone" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <GlassInput label="Business Category" required value={form.businessCategory} onChange={(e) => setForm({ ...form, businessCategory: e.target.value })} placeholder="e.g. FinTech, Healthcare, D2C" />
              <GlassInput label="Expected Deadline" type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
              <GlassInput label="Budget Range (INR)" value={form.budgetRange} onChange={(e) => setForm({ ...form, budgetRange: e.target.value })} />
            </div>

            <GlassInput label="Reference Websites" value={form.referenceWebsites} onChange={(e) => setForm({ ...form, referenceWebsites: e.target.value })} placeholder="https://..." />
            <GlassTextarea label="Project Requirements & Goals" required value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} />

            <div className="space-y-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Required Modules</span>
              <div className="flex flex-wrap gap-2">
                {FEATURE_OPTIONS.map((feat) => {
                  const active = form.features.includes(feat);
                  return (
                    <button
                      key={feat}
                      type="button"
                      onClick={() => toggleFeature(feat)}
                      className={`px-3 py-1.5 rounded-full text-xs border transition cursor-pointer ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]'
                          : 'border-[var(--border-primary)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {feat}
                    </button>
                  );
                })}
              </div>
            </div>

            <WaterPillButton type="submit" loading={submittingIntake}>
              <Plus className="w-4 h-4" /> Submit Intake & Generate Project Draft
            </WaterPillButton>
          </form>
        </LiquidGlassCard>

        <LiquidGlassCard className="lg:col-span-2 space-y-3" loading={isFetching} skeletonLines={6}>
          <h3 className="text-base font-bold flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-[var(--accent-primary)]" /> Recent Client Intakes ({db.clientIntakes.length})
          </h3>
          <div className="space-y-3">
            {db.clientIntakes.map((intake) => (
              <div key={intake.id} className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{intake.clientName}</span>
                  <Badge tone="cyan">{intake.budgetRange}</Badge>
                </div>
                <p className="text-xs text-[var(--text-secondary)]">{intake.businessCategory} • Due {formatDate(intake.deadline)}</p>
                <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{intake.requirements}</p>
                <div className="flex gap-2 pt-1">
                  {intake.linkedWorkspaceId && (
                    <WaterPillButton size="sm" variant="ghost" onClick={() => navigate(`/workspaces/${intake.linkedWorkspaceId}`)}>
                      Open Draft
                    </WaterPillButton>
                  )}
                  <WaterPillButton size="sm" onClick={() => navigate('/web/quotations')}>
                    Create Quotation
                  </WaterPillButton>
                  {canDeleteIntake && (
                    <WaterPillButton size="sm" variant="danger" onClick={() => setDeleteTarget(intake)}>
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </WaterPillButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        </LiquidGlassCard>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Client Intake"
        message={`Delete client intake for "${deleteTarget?.clientName || ''}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteClientIntake, user, deleteTarget.id);
            toast.success('Intake Deleted', deleteTarget.clientName);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
