import React, { useMemo, useState } from 'react';
import { CheckCircle2, Download, FileDown, Send, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, formatINR } from '../../utils/calculations';
import { generatePayslipPDF } from '../../utils/pdfGenerator';
import { hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import DataTable from '../../components/tables/DataTable';
import WaterPillButton from '../../components/glass/WaterPillButton';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function PayoutPortal() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { division } = useDivision();
  const { toast } = useToast();

  const canDisburse = hasPermission(user, PERMISSIONS.PAYOUT_DISBURSE);
  const isFetching = useFetchLoading([], 250);
  const [disbursing, wrapDisburse] = useAsyncSubmit();
  const [disburseTarget, setDisburseTarget] = useState(null);
  const [txnId, setTxnId] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));

  const visibleRecords = useMemo(() => {
    return (db.payrolls || []).filter((p) => {
      if (division !== 'ALL' && p.division !== division) return false;
      if (user.role === ROLES.STAFF || user.role === ROLES.ADMIN) {
        return p.staffId === user.id;
      }
      if (user.role === ROLES.PAYOUT) {
        return ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'PAID', 'ON_HOLD'].includes(p.status);
      }
      return ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'PAID', 'ON_HOLD'].includes(p.status);
    });
  }, [db.payrolls, division, user]);

  const readyQueue = visibleRecords.filter((p) => ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'].includes(p.status));
  const paidList = visibleRecords.filter((p) => p.status === 'PAID');

  const handleDisburse = async (e) => {
    e.preventDefault();
    try {
      const updated = await runAction(service.disbursePayout, user, disburseTarget.id, {
        transactionId: txnId,
        paymentDate: payDate,
      });
      toast.success('Disbursement Recorded', `Paid ${formatINR(updated.netPayable)} via ${updated.transactionId}`);
      setDisburseTarget(null);
      setTxnId('');
    } catch (err) {
      toast.error('Disbursement Blocked', err.message);
    }
  };

  const handleExportCSV = () => {
    const header = 'Employee,Division,Month,Year,NetPayableINR,Status,TransactionID,PaidAt\n';
    const rows = visibleRecords
      .map((r) => `${r.employeeName},${r.division},${r.month},${r.year},${r.netPayable},${r.status},${r.transactionId || ''},${r.paidAt || ''}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `STACKYR_Payout_Report_${division}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Report Exported', 'Downloaded CSV financial report.');
  };

  const columns = [
    { key: 'employeeName', label: 'Employee', sortable: true },
    { key: 'division', label: 'Division', render: (r) => <Badge tone="cyan">{r.division}</Badge> },
    { key: 'month', label: 'Period', render: (r) => `${r.month} ${r.year}` },
    {
      key: 'netPayable',
      label: 'Net Payable',
      sortable: true,
      render: (r) => <span className="font-bold text-emerald-400">{formatINR(r.netPayable)}</span>,
    },
    { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
    {
      key: 'transactionId',
      label: 'UTR / Transaction Ref',
      render: (r) => (
        <span className="font-mono text-xs text-[var(--text-secondary)]">
          {r.transactionId || 'Awaiting UTR'}
        </span>
      ),
    },
    { key: 'paidAt', label: 'Paid Date', render: (r) => (r.paidAt ? formatDate(r.paidAt) : '—') },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          {canDisburse && ['FOUNDER_APPROVED', 'READY_FOR_PAYOUT'].includes(r.status) && (
            <WaterPillButton
              size="sm"
              variant="emerald"
              onClick={() => {
                setDisburseTarget(r);
                setTxnId(`UTR${Date.now().toString().slice(-8)}`);
              }}
            >
              <Send className="w-3.5 h-3.5" /> Mark Paid
            </WaterPillButton>
          )}
          <WaterPillButton
            size="sm"
            variant="ghost"
            onClick={async () => {
              const emp = db.users.find((u) => u.id === r.staffId);
              await generatePayslipPDF({ payout: r, employee: emp });
              toast.success('Payslip Downloaded', `Generated PDF payslip for ${r.employeeName}.`);
            }}
          >
            <FileDown className="w-3.5 h-3.5" /> PDF Payslip
          </WaterPillButton>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payout & Payslip Portal"
        subtitle={
          user.role === ROLES.STAFF || user.role === ROLES.ADMIN
            ? 'Your personal salary disbursements and downloadable STACKYR PDF payslips'
            : 'Authorized disbursement queue, UTR verification, and branded PDF payslips'
        }
        badge={canDisburse ? 'DISBURSEMENT CLEARANCE' : 'PAYSLIP PORTAL'}
        actions={
          (user.role === ROLES.PAYOUT || user.role === ROLES.FOUNDER) && (
            <WaterPillButton variant="ghost" onClick={handleExportCSV}>
              <Download className="w-4 h-4" /> Export Financial CSV
            </WaterPillButton>
          )
        }
      />

      <div className="grid sm:grid-cols-3 gap-4">
        <StatCard
          loading={isFetching}
          label="Pending Disbursements"
          value={readyQueue.length}
          sub={formatINR(readyQueue.reduce((s, r) => s + r.netPayable, 0))}
          icon={Wallet}
        />
        <StatCard
          loading={isFetching}
          label="Completed Payouts"
          value={paidList.length}
          sub={formatINR(paidList.reduce((s, r) => s + r.netPayable, 0))}
          icon={CheckCircle2}
        />
        <StatCard loading={isFetching} label="Duplicate Guard" value="Active" sub="Unique UTR enforced" icon={Send} />
      </div>

      <DataTable
        loading={isFetching}
        columns={columns}
        data={visibleRecords}
        searchableKeys={['employeeName', 'transactionId', 'month', 'status']}
        searchPlaceholder="Search employee, UTR reference, month..."
      />

      <GlassModal
        open={Boolean(disburseTarget)}
        onClose={() => setDisburseTarget(null)}
        title={`Confirm Disbursement — ${disburseTarget?.employeeName}`}
        subtitle={`Amount: ${formatINR(disburseTarget?.netPayable)} • ${disburseTarget?.month} ${disburseTarget?.year}`}
      >
        <form onSubmit={wrapDisburse(handleDisburse)} className="space-y-4">
          <GlassInput
            label="Bank UTR / Transaction Reference ID"
            required
            value={txnId}
            onChange={(e) => setTxnId(e.target.value)}
            placeholder="e.g. UTR20261204STK992"
          />
          <GlassInput label="Payment Date" type="date" required value={payDate} onChange={(e) => setPayDate(e.target.value)} />
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setDisburseTarget(null)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" variant="emerald" loading={disbursing}>
              <CheckCircle2 className="w-4 h-4" /> Confirm & Mark PAID
            </WaterPillButton>
          </div>
        </form>
      </GlassModal>
    </div>
  );
}
