import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Edit3,
  FileText,
  Plus,
  Save,
  Scale,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import BrandLogo from '../../components/shared/BrandLogo';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import { GlassInput, GlassTextarea } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { DetailPageSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

const DOC_TABS = [
  { key: 'about', label: 'About Company', path: '/about', icon: Building2 },
  { key: 'privacy', label: 'Privacy Policy', path: '/privacy-policy', icon: ShieldCheck },
  { key: 'terms', label: 'Terms & Conditions', path: '/terms', icon: Scale },
  { key: 'discipline', label: 'Staff Discipline', path: '/staff-discipline', icon: UserCheck },
];

export default function CompanyDocumentPage({ docKey = 'about' }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const settings = db.companySettings || {};
  const doc = settings.legalAndDocs?.[docKey] || {
    title: 'Company Document',
    subtitle: '',
    updatedAt: new Date().toISOString().slice(0, 10),
    updatedBy: 'Founder',
    sections: [],
  };

  const isFounder = user?.role === ROLES.FOUNDER;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(doc);
  const isFetching = useFetchLoading([docKey], 220, false);
  const [savingDoc, wrapSaveDoc] = useAsyncSubmit();

  useEffect(() => {
    setDraft(doc);
    setEditing(false);
  }, [docKey, doc.updatedAt]);

  if (isFetching) {
    return <DetailPageSkeleton showAvatar={false} />;
  }

  const updateSection = (idx, field, val) => {
    setDraft((prev) => {
      const next = [...(prev.sections || [])];
      next[idx] = { ...next[idx], [field]: val };
      return { ...prev, sections: next };
    });
  };

  const addSection = () => {
    setDraft((prev) => ({
      ...prev,
      sections: [
        ...(prev.sections || []),
        { id: `sec_${Date.now()}`, heading: 'New Policy Section', body: 'Describe details here...' },
      ],
    }));
  };

  const removeSection = (idx) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await runAction(service.updateCompanyDocument, user, docKey, draft);
      toast.success('Page Updated', `Saved changes to "${draft.title}".`);
      setEditing(false);
    } catch (err) {
      toast.error('Update Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      {!user && (
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
        </button>
      )}

      <PageHeader
        title={doc.title}
        subtitle={doc.subtitle}
        badge={`UPDATED ${formatDate(doc.updatedAt)}`}
        actions={
          isFounder && (
            <>
              <WaterPillButton variant="ghost" size="sm" onClick={() => navigate('/settings/company')}>
                Brand & Logo Settings
              </WaterPillButton>
              <WaterPillButton
                size="sm"
                variant={editing ? 'ghost' : 'primary'}
                onClick={() => {
                  setDraft(doc);
                  setEditing((v) => !v);
                }}
              >
                <Edit3 className="w-3.5 h-3.5" />
                {editing ? 'Cancel Edit' : 'Edit Page (Founder)'}
              </WaterPillButton>
            </>
          )
        }
      />

      {/* Quick Switcher Across All 4 Company & Policy Pages */}
      <div className="flex flex-wrap gap-2">
        {DOC_TABS.map((t) => {
          const Icon = t.icon;
          const active = t.key === docKey;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => navigate(t.path)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                active
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
                  : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Organization Identity Strip */}
      <LiquidGlassCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <BrandLogo size="lg" showSubtitle subtitleOverride={settings.companyName} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
          <Badge tone="indigo">Applies to All Divisions & Staff</Badge>
          <span>Approved by: {doc.updatedBy || 'Founder'}</span>
        </div>
      </LiquidGlassCard>

      {/* Founder Live Editor OR Clean Read View */}
      {editing && isFounder ? (
        <form onSubmit={wrapSaveDoc(handleSave)} className="space-y-4">
          <LiquidGlassCard className="space-y-4">
            <h3 className="text-base font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-[var(--accent-primary)]" /> Edit Page Metadata
            </h3>
            <div className="grid sm:grid-cols-2 gap-4">
              <GlassInput
                label="Page Title"
                required
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
              <GlassInput
                label="Subtitle / Summary"
                value={draft.subtitle}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
              />
            </div>
          </LiquidGlassCard>

          <div className="space-y-4">
            {(draft.sections || []).map((sec, idx) => (
              <LiquidGlassCard key={sec.id || idx} className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                    Section {idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeSection(idx)}
                    className="inline-flex items-center gap-1 text-xs text-red-400 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
                <GlassInput
                  label="Section Heading"
                  required
                  value={sec.heading}
                  onChange={(e) => updateSection(idx, 'heading', e.target.value)}
                />
                <GlassTextarea
                  label="Content"
                  rows={4}
                  required
                  value={sec.body}
                  onChange={(e) => updateSection(idx, 'body', e.target.value)}
                />
              </LiquidGlassCard>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <WaterPillButton type="button" variant="ghost" onClick={addSection}>
              <Plus className="w-4 h-4" /> Add Section
            </WaterPillButton>
            <div className="flex gap-2">
              <WaterPillButton type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </WaterPillButton>
              <WaterPillButton type="submit" variant="emerald" loading={savingDoc}>
                <Save className="w-4 h-4" /> Save & Publish Changes
              </WaterPillButton>
            </div>
          </div>
        </form>
      ) : (
        <div className="grid gap-4">
          {(doc.sections || []).map((sec) => (
            <LiquidGlassCard key={sec.id} className="space-y-2">
              <h3 className="text-base font-bold text-[var(--text-primary)]">{sec.heading}</h3>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                {sec.body}
              </p>
            </LiquidGlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
