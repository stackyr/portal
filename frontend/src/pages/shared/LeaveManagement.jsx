import React, { useMemo, useState } from 'react';
import { Check, PlaneTakeoff, Plus, Trash2, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import WaterPillButton from '../../components/glass/WaterPillButton';
import DataTable from '../../components/tables/DataTable';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput, GlassSelect, GlassTextarea } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function LeaveManagement() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const canApprove = hasPermission(user, PERMISSIONS.LEAVE_APPROVE);
  const isFetching = useFetchLoading([], 240, false);
  const [submittingLeave, wrapLeaveSubmit] = useAsyncSubmit();
  const [modalOpen, setModalOpen] = useState(false);
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    leaveType: 'CASUAL',
    fromDate: new Date().toISOString().slice(0, 10),
    toDate: new Date().toISOString().slice(0, 10),
    reason: '',
  });

  const visibleLeaves = useMemo(() => {
    return canApprove ? db.leaves : db.leaves.filter((l) => l.userId === user.id);
  }, [db.leaves, canApprove, user.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.reason.trim()) return toast.warning('Reason Required', 'Please specify a reason for leave.');
    try {
      await runAction(service.submitLeaveRequest, user, form);
      toast.success('Leave Requested', 'Submitted to HR for approval.');
      setModalOpen(false);
      setForm({ ...form, reason: '' });
    } catch (err) {
      toast.error('Submission Failed', err.message);
    }
  };

  const columns = [
    { key: 'employeeName', label: 'Employee', sortable: true },
    { key: 'division', label: 'Division', render: (r) => <Badge tone="cyan">{r.division}</Badge> },
    { key: 'leaveType', label: 'Type', render: (r) => <Badge tone="indigo">{r.leaveType}</Badge> },
    { key: 'fromDate', label: 'Dates', render: (r) => `${formatDate(r.fromDate)} → ${formatDate(r.toDate)}` },
    { key: 'reason', label: 'Reason' },
    { key: 'status', label: 'Status', sortable: true, render: (r) => <Badge>{r.status}</Badge> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          {canApprove && r.status === 'PENDING' && (
            <>
              <WaterPillButton
                size="sm"
                variant="emerald"
                onClick={async () => {
                  await runAction(service.reviewLeave, user, r.id, 'APPROVED', 'Approved');
                  toast.success('Leave Approved', `${r.employeeName}'s leave approved.`);
                }}
              >
                <Check className="w-3.5 h-3.5" /> Approve
              </WaterPillButton>
              <WaterPillButton size="sm" variant="danger" onClick={() => setRejectModal(r)}>
                <X className="w-3.5 h-3.5" /> Reject
              </WaterPillButton>
            </>
          )}
          {r.userId === user.id && r.status === 'PENDING' && (
            <WaterPillButton
              size="sm"
              variant="ghost"
              onClick={async () => {
                await runAction(service.reviewLeave, { ...user, role: 'HR' }, r.id, 'CANCELLED', 'Cancelled by employee');
                toast.info('Leave Cancelled', 'Your leave request was cancelled.');
              }}
            >
              Cancel
            </WaterPillButton>
          )}
          {r.reviewerComment && r.status !== 'PENDING' && (
            <span className="text-[11px] text-[var(--text-secondary)]">{r.reviewerComment}</span>
          )}
          {(canApprove || (r.userId === user.id && r.status === 'PENDING')) && (
            <WaterPillButton
              size="sm"
              variant="danger"
              onClick={() => setDeleteTarget(r)}
              title="Delete Leave Request"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </WaterPillButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave Management"
        subtitle="Submit leave requests, track balances, and manage HR approvals"
        badge={`${visibleLeaves.filter((l) => l.status === 'PENDING').length} PENDING`}
        actions={
          <WaterPillButton onClick={() => setModalOpen(true)}>
            <Plus className="w-4 h-4" /> Apply for Leave
          </WaterPillButton>
        }
      />

      <DataTable
        loading={isFetching}
        columns={columns}
        data={visibleLeaves}
        searchableKeys={['employeeName', 'leaveType', 'reason', 'status']}
        searchPlaceholder="Search leave requests..."
      />

      <GlassModal open={modalOpen} onClose={() => setModalOpen(false)} title="Submit Leave Request">
        <form onSubmit={wrapLeaveSubmit(handleSubmit)} className="space-y-4">
          <GlassSelect label="Leave Type" value={form.leaveType} onChange={(e) => setForm({ ...form, leaveType: e.target.value })}>
            <option value="CASUAL">CASUAL</option>
            <option value="SICK">SICK</option>
            <option value="EARNED">EARNED</option>
            <option value="UNPAID">UNPAID</option>
          </GlassSelect>
          <div className="grid grid-cols-2 gap-3">
            <GlassInput label="From Date" type="date" required value={form.fromDate} onChange={(e) => setForm({ ...form, fromDate: e.target.value })} />
            <GlassInput label="To Date" type="date" required value={form.toDate} onChange={(e) => setForm({ ...form, toDate: e.target.value })} />
          </div>
          <GlassTextarea
            label="Reason"
            required
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            placeholder="Describe leave reason..."
          />
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setModalOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={submittingLeave}>
              <PlaneTakeoff className="w-4 h-4" /> Submit Request
            </WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <GlassModal open={Boolean(rejectModal)} onClose={() => setRejectModal(null)} title="Reject Leave Request" maxWidth="max-w-md">
        <div className="space-y-4">
          <GlassTextarea
            label="Rejection Reason"
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="Explain why the leave cannot be granted..."
          />
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setRejectModal(null)}>Cancel</WaterPillButton>
            <WaterPillButton
              variant="danger"
              onClick={async () => {
                await runAction(service.reviewLeave, user, rejectModal.id, 'REJECTED', rejectReason || 'Declined by HR');
                toast.info('Leave Rejected', `Declined leave for ${rejectModal.employeeName}.`);
                setRejectModal(null);
                setRejectReason('');
              }}
            >
              Confirm Rejection
            </WaterPillButton>
          </div>
        </div>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Leave Request"
        message={`Delete leave request from ${deleteTarget?.employeeName || ''} (${formatDate(deleteTarget?.fromDate)})?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteLeave, user, deleteTarget.id);
            toast.success('Leave Deleted', deleteTarget.employeeName);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
