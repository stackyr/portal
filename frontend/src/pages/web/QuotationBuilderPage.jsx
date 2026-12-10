import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileDown, Plus, Trash2, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { calculateQuotationTotals, formatINR } from '../../utils/calculations';
import { generateQuotationPDF } from '../../utils/pdfGenerator';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function QuotationBuilderPage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const canApprove = hasPermission(user, PERMISSIONS.QUOTATION_APPROVE);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const canCreate = hasPermission(user, PERMISSIONS.QUOTATION_CREATE);
  const isFetching = useFetchLoading([], 250, false);
  const [savingQuote, wrapSaveQuote] = useAsyncSubmit();

  const [builderOpen, setBuilderOpen] = useState(false);
  const [form, setForm] = useState({
    projectTitle: '',
    clientName: '',
    clientEmail: '',
    discountType: 'FLAT',
    discountValue: 0,
    taxPercent: db.companySettings?.defaultTaxPercent ?? 18,
    items: [
      { id: '1', name: 'Frontend React + Liquid Glass UI', category: 'FRONTEND', quantity: 1, unitPrice: 95000 },
      { id: '2', name: 'Node/Express + MongoDB API Architecture', category: 'BACKEND', quantity: 1, unitPrice: 110000 },
    ],
  });

  const liveTotals = useMemo(() => calculateQuotationTotals(form), [form]);

  const addLineItem = () => {
    setForm((f) => ({
      ...f,
      items: [
        ...f.items,
        { id: String(Date.now()), name: 'Custom Service / Hosting', category: 'HOSTING', quantity: 1, unitPrice: 15000 },
      ],
    }));
  };

  const updateItem = (idx, key, val) => {
    setForm((f) => {
      const next = [...f.items];
      next[idx] = { ...next[idx], [key]: val };
      return { ...f, items: next };
    });
  };

  const removeItem = (idx) => {
    setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  };

  const handleSaveQuotation = async (e) => {
    e.preventDefault();
    try {
      const created = await runAction(service.createQuotation, user, form);
      toast.success('Quotation Generated', `${created.id} sent for Founder approval (${formatINR(created.totalINR)}).`);
      setBuilderOpen(false);
    } catch (err) {
      toast.error('Error', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Smart Quotation Builder (INR)"
        subtitle="Configure module pricing, GST, discounts, Founder authorization, and branded PDF proposals"
        badge={`${db.quotations.length} QUOTATIONS`}
        actions={
          canCreate && (
            <WaterPillButton onClick={() => setBuilderOpen(true)}>
              <Plus className="w-4 h-4" /> New Quotation
            </WaterPillButton>
          )
        }
      />

      {isFetching ? (
        <CardGridSkeleton count={4} colsClass="grid lg:grid-cols-2 gap-5" />
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
          {db.quotations.map((q) => (
          <LiquidGlassCard key={q.id} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-[var(--accent-primary)]">{q.id}</div>
                <h3 className="text-lg font-bold">{q.projectTitle}</h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {q.clientName} ({q.clientEmail})
                </p>
              </div>
              <Badge>{q.status}</Badge>
            </div>

            <div className="space-y-1.5 text-xs border-y border-[var(--border-primary)] py-3">
              {q.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">
                    {it.name} × {it.quantity}
                  </span>
                  <span className="font-semibold">{formatINR(it.quantity * it.unitPrice)}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs">
              <div className="text-[var(--text-secondary)]">
                Subtotal {formatINR(q.subtotal)} • Tax {formatINR(q.tax)} • Discount {formatINR(q.discount)}
              </div>
              <div className="text-lg font-bold text-emerald-400">{formatINR(q.totalINR)}</div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <WaterPillButton
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await generateQuotationPDF({ quotation: q });
                  toast.success('PDF Downloaded', `Saved ${q.id}.pdf`);
                }}
              >
                <FileDown className="w-3.5 h-3.5" /> Export PDF
              </WaterPillButton>

              {canApprove && q.status === 'PENDING_FOUNDER' && (
                <>
                  <WaterPillButton
                    size="sm"
                    variant="danger"
                    onClick={async () => {
                      await runAction(service.approveQuotation, user, q.id, 'REJECTED');
                      toast.info('Quotation Rejected', q.id);
                    }}
                  >
                    <XCircle className="w-3.5 h-3.5" /> Reject
                  </WaterPillButton>
                  <WaterPillButton
                    size="sm"
                    variant="emerald"
                    onClick={async () => {
                      await runAction(service.approveQuotation, user, q.id, 'APPROVED');
                      toast.success('Quotation Approved', `${q.id} is officially approved.`);
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                  </WaterPillButton>
                </>
              )}

              {canApprove && (
                <WaterPillButton
                  size="sm"
                  variant="danger"
                  onClick={() => setDeleteTarget(q)}
                  title="Delete Quotation"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </WaterPillButton>
              )}
            </div>
          </LiquidGlassCard>
          ))}
        </div>
      )}

      {/* Quotation Builder Modal */}
      <GlassModal open={builderOpen} onClose={() => setBuilderOpen(false)} title="Build INR Commercial Quotation" maxWidth="max-w-3xl">
        <form onSubmit={wrapSaveQuote(handleSaveQuotation)} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <GlassInput label="Project Title" required value={form.projectTitle} onChange={(e) => setForm({ ...form, projectTitle: e.target.value })} />
            <GlassInput label="Client Name" required value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
            <GlassInput label="Client Email" type="email" required value={form.clientEmail} onChange={(e) => setForm({ ...form, clientEmail: e.target.value })} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">Modules & Services</span>
              <WaterPillButton size="sm" variant="ghost" onClick={addLineItem}>
                <Plus className="w-3.5 h-3.5" /> Add Row
              </WaterPillButton>
            </div>
            {form.items.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-end">
                <GlassInput className="col-span-5" label={idx === 0 ? 'Item' : undefined} value={item.name} onChange={(e) => updateItem(idx, 'name', e.target.value)} />
                <GlassSelect className="col-span-3" label={idx === 0 ? 'Category' : undefined} value={item.category} onChange={(e) => updateItem(idx, 'category', e.target.value)}>
                  <option value="FRONTEND">Frontend</option>
                  <option value="BACKEND">Backend</option>
                  <option value="DESIGN">UI/UX Design</option>
                  <option value="HOSTING">Hosting</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="CUSTOM">Custom</option>
                </GlassSelect>
                <GlassInput className="col-span-1" type="number" min={1} label={idx === 0 ? 'Qty' : undefined} value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', Number(e.target.value))} />
                <GlassInput className="col-span-2" type="number" min={0} label={idx === 0 ? 'Rate (₹)' : undefined} value={item.unitPrice} onChange={(e) => updateItem(idx, 'unitPrice', Number(e.target.value))} />
                <button type="button" onClick={() => removeItem(idx)} className="col-span-1 p-2.5 text-red-400 hover:bg-red-500/10 rounded-xl cursor-pointer">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <GlassSelect label="Discount Type" value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value })}>
              <option value="FLAT">Flat INR (₹)</option>
              <option value="PERCENT">Percentage (%)</option>
            </GlassSelect>
            <GlassInput label="Discount Value" type="number" min={0} value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })} />
            <GlassInput label="GST / Tax (%)" type="number" min={0} value={form.taxPercent} onChange={(e) => setForm({ ...form, taxPercent: Number(e.target.value) })} />
          </div>

          <div className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>Subtotal: <strong>{formatINR(liveTotals.subtotal)}</strong></span>
            <span>Discount: <strong>-{formatINR(liveTotals.discount)}</strong></span>
            <span>Tax: <strong>{formatINR(liveTotals.tax)}</strong></span>
            <span className="text-base font-bold text-emerald-400">Total: {formatINR(liveTotals.totalINR)}</span>
          </div>

          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setBuilderOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={savingQuote}>Submit for Founder Approval</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Quotation"
        message={`Delete quotation "${deleteTarget?.id || ''}" (${deleteTarget?.projectTitle || ''})? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteQuotation, user, deleteTarget.id);
            toast.success('Quotation Deleted', deleteTarget.id);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
