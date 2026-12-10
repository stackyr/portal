import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, PauseCircle, Plus, Send, Trash2, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
import { useToast } from '../../contexts/ToastContext';
import { calculateNetPayable, formatINR } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import DataTable from '../../components/tables/DataTable';
import WaterPillButton from '../../components/glass/WaterPillButton';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function PayrollManagement() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { division } = useDivision();
  const { toast } = useToast();

  const canDraft = hasPermission(user, PERMISSIONS.PAYROLL_DRAFT);
  const canApprove = hasPermission(user, PERMISSIONS.PAYROLL_APPROVE);
  const isFetching = useFetchLoading([], 250);

  const [draftOpen, setDraftOpen] = useState(false);
  const [savingPayroll, wrapSavePayroll] = useAsyncSubmit();
  const [reviewTarget, setReviewTarget] = useState(null);
  const [founderComment, setFounderComment] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    staffId: db.users[0]?.id || '',
    month: 'December',
    year: 2026,
    baseAmount: db.users[0]?.baseSalary || 80000,
    bonuses: 0,
    appMarginBonus: 0,
    allowances: 3000,
    deductions: 2000,
    submitForReview: true,
  });

  const liveCalc = useMemo(() => calculateNetPayable(form), [form]);

  const payrolls = useMemo(() => {
    return (db.payrolls || []).filter((p) => division === 'ALL' || p.division === division);
  }, [db.payrolls, division]);

  const handleSelectEmployee = (staffId) => {
    const emp = db.users.find((u) => u.id === staffId);
    setForm((f) => ({ ...f, staffId, baseAmount: emp?.baseSalary || 60000 }));
  };

  const handleCreateDraft = async (e) => {
    e.preventDefault();
    try {
      const rec = await runAction(service.createPayrollDraft, user, form);
      toast.success('Payroll Created', `${rec.employeeName} — ${rec.status} (${formatINR(rec.netPayable)})`);
      setDraftOpen(false);
    } catch (err) {
      toast.error('Payroll Error', err.message);
    }
  };

  const handleTransition = async (id, status, comment = '') => {
    try {
      await runAction(service.transitionPayrollStatus, user, id, status, comment);
      toast.success('Payroll Updated', `Transitioned to ${status}`);
      setReviewTarget(null);
      setFounderComment('');
    } catch (err) {
      toast.error('Action Blocked', err.message);
    }
  };

  const columns = [
    { key: 'employeeName', label: 'Employee', sortable: true },
    { key: 'division', label: 'Division', render: (r) => <Badge tone="cyan">{r.division}</Badge> },
    { key: 'month', label: 'Cycle', render: (r) => `${r.month} ${r.year}` },
    { key: 'baseAmount', label: 'Base', render: (r) => formatINR(r.baseAmount) },
    { key: 'bonuses', label: 'Bonus + App', render: (r) => formatINR((r.bonuses || 0) + (r.appMarginBonus || 0)) },
    { key: 'deductions', label: 'Deductions', render: (r) => formatINR(r.deductions) },
    {
      key: 'netPayable',
      label: 'Net Payable',
      sortable: true,
      render: (r) => <span className="font-bold text-emerald-400">{formatINR(r.netPayable)}</span>,
    },
    { key: 'status', label: 'Workflow State', sortable: true, render: (r) => <Badge>{r.status}</Badge> },
    {
      key: 'actions',
      label: 'Workflow Actions',
      render: (r) => (
        <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canDraft && r.status === 'HR_DRAFT' && (
            <WaterPillButton size="sm" onClick={() => handleTransition(r.id, 'FOUNDER_REVIEW')}>
              <Send className="w-3 h-3" /> Send to Founder
            </WaterPillButton>
          )}
          {canApprove && ['FOUNDER_REVIEW', 'HR_DRAFT', 'ON_HOLD'].includes(r.status) && (
            <WaterPillButton
              size="sm"
              variant="emerald"
              onClick={() => {
                setReviewTarget(r);
                setFounderComment(r.founderComment || '');
              }}
            >
              Review / Approve
            </WaterPillButton>
          )}
          {r.status === 'PAID' && (
            <span className="text-[11px] font-mono text-[var(--text-secondary)]">{r.transactionId}</span>
          )}
          {r.status !== 'PAID' && (canDraft || canApprove) && (
            <WaterPillButton
              size="sm"
              variant="danger"
              onClick={() => setDeleteTarget(r)}
              title="Delete Payroll Entry"
            >
              <Trash2 className="w-3 h-3" />
            </WaterPillButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll Lifecycle Engine"
        subtitle="HR_DRAFT → FOUNDER_REVIEW → FOUNDER_APPROVED → READY_FOR_PAYOUT → PAID"
        badge={`${payrolls.filter((p) => p.status === 'FOUNDER_REVIEW').length} AWAITING FOUNDER`}
        actions={
          canDraft && (
            <WaterPillButton onClick={() => setDraftOpen(true)}>
              <Plus className="w-4 h-4" /> Prepare Monthly Payroll
            </WaterPillButton>
          )
        }
      />

      <div className="grid sm:grid-cols-4 gap-4">
        <StatCard loading={isFetching} label="HR Drafts" value={payrolls.filter((p) => p.status === 'HR_DRAFT').length} icon={FileSpreadsheet} />
        <StatCard loading={isFetching} label="Founder Review" value={payrolls.filter((p) => p.status === 'FOUNDER_REVIEW').length} icon={Send} />
        <StatCard
          loading={isFetching}
          label="Ready for Payout"
          value={payrolls.filter((p) => ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'].includes(p.status)).length}
          icon={CheckCircle2}
        />
        <StatCard
          loading={isFetching}
          label="Total Cycle Pool"
          value={formatINR(payrolls.reduce((s, p) => s + p.netPayable, 0), { compact: true })}
          icon={FileSpreadsheet}
        />
      </div>

      <DataTable
        loading={isFetching}
        columns={columns}
        data={payrolls}
        searchableKeys={['employeeName', 'month', 'status']}
        searchPlaceholder="Search employee, month, status..."
      />

      {/* Prepare Payroll Draft Modal */}
      <GlassModal open={draftOpen} onClose={() => setDraftOpen(false)} title="Prepare Employee Payroll">
        <form onSubmit={wrapSavePayroll(handleCreateDraft)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <GlassSelect label="Employee" value={form.staffId} onChange={(e) => handleSelectEmployee(e.target.value)}>
              {db.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.employeeId})
                </option>
              ))}
            </GlassSelect>
            <div className="grid grid-cols-2 gap-2">
              <GlassSelect label="Month" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })}>
                {['October', 'November', 'December', 'January'].map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </GlassSelect>
              <GlassInput label="Year" type="number" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
            </div>
            <GlassInput label="Base Salary (INR)" type="number" value={form.baseAmount} onChange={(e) => setForm({ ...form, baseAmount: e.target.value })} />
            <GlassInput label="Approved Bonuses (INR)" type="number" value={form.bonuses} onChange={(e) => setForm({ ...form, bonuses: e.target.value })} />
            <GlassInput label="App Revenue Bonus (INR)" type="number" value={form.appMarginBonus} onChange={(e) => setForm({ ...form, appMarginBonus: e.target.value })} />
            <GlassInput label="Other Allowances (INR)" type="number" value={form.allowances} onChange={(e) => setForm({ ...form, allowances: e.target.value })} />
            <GlassInput label="Deductions (INR)" type="number" value={form.deductions} onChange={(e) => setForm({ ...form, deductions: e.target.value })} />
          </div>

          <div className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex items-center justify-between">
            <span className="text-xs text-[var(--text-secondary)]">Calculated Net Payable</span>
            <span className="text-xl font-bold text-emerald-400">{formatINR(liveCalc.netPayable)}</span>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={form.submitForReview}
              onChange={(e) => setForm({ ...form, submitForReview: e.target.checked })}
            />
            Submit directly to Founder Review (otherwise save as HR_DRAFT)
          </label>

          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setDraftOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={savingPayroll}>Save Payroll Entry</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      {/* Founder Review Modal */}
      <GlassModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title={`Founder Review — ${reviewTarget?.employeeName}`}
        subtitle={`${reviewTarget?.month} ${reviewTarget?.year} • Net Payable: ${formatINR(reviewTarget?.netPayable)}`}
      >
        <div className="space-y-4">
          <GlassInput
            label="Internal Founder Comment"
            value={founderComment}
            onChange={(e) => setFounderComment(e.target.value)}
            placeholder="Approval note or revision feedback..."
          />
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <WaterPillButton
              variant="danger"
              onClick={() => handleTransition(reviewTarget.id, 'REJECTED', founderComment || 'Revision requested by Founder')}
            >
              <XCircle className="w-4 h-4" /> Reject
            </WaterPillButton>
            <WaterPillButton
              variant="ghost"
              onClick={() => handleTransition(reviewTarget.id, 'ON_HOLD', founderComment || 'Placed on hold')}
            >
              <PauseCircle className="w-4 h-4" /> Hold
            </WaterPillButton>
            <WaterPillButton
              variant="emerald"
              onClick={() => handleTransition(reviewTarget.id, 'READY_FOR_PAYOUT', founderComment || 'Approved for disbursement')}
            >
              <CheckCircle2 className="w-4 h-4" /> Approve for Payout
            </WaterPillButton>
          </div>
        </div>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Payroll Entry"
        message={`Delete payroll entry for ${deleteTarget?.employeeName || ''} (${deleteTarget?.month || ''} ${deleteTarget?.year || ''})?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deletePayroll, user, deleteTarget.id);
            toast.success('Payroll Deleted', `${deleteTarget.employeeName} (${deleteTarget.month})`);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
