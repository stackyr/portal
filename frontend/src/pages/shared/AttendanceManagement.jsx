import React, { useMemo, useState } from 'react';
import { CalendarCheck, Clock, LogIn, LogOut, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import DataTable from '../../components/tables/DataTable';
import Badge from '../../components/ui/Badge';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function AttendanceManagement() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const canManageAll = hasPermission(user, PERMISSIONS.ATTENDANCE_MANAGE);
  const isFetching = useFetchLoading([], 240, false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const todayStr = new Date().toISOString().slice(0, 10);
  const todayMine = db.attendance.find((a) => a.userId === user.id && a.date === todayStr);

  const visibleRecords = useMemo(() => {
    const list = canManageAll ? db.attendance : db.attendance.filter((a) => a.userId === user.id);
    return list.map((a) => {
      const emp = db.users.find((u) => u.id === a.userId);
      return { ...a, employeeName: emp?.name || 'Unknown', division: emp?.division || 'WEB' };
    });
  }, [db.attendance, db.users, canManageAll, user.id]);

  const myRecords = db.attendance.filter((a) => a.userId === user.id);
  const totalHours = myRecords.reduce((s, r) => s + (Number(r.hours) || 0), 0).toFixed(1);

  const handleClock = async () => {
    try {
      const res = await runAction(service.checkInOut, user);
      toast.success(
        res.action === 'CHECK_IN' ? 'Checked In' : 'Checked Out',
        `Recorded at ${res.action === 'CHECK_IN' ? res.record.checkIn : res.record.checkOut}`
      );
    } catch (err) {
      toast.warning('Attendance Info', err.message);
    }
  };

  // Current month calendar cells
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const columns = [
    { key: 'employeeName', label: 'Employee', sortable: true },
    { key: 'division', label: 'Division', render: (r) => <Badge tone="cyan">{r.division}</Badge> },
    { key: 'date', label: 'Date', sortable: true, render: (r) => formatDate(r.date) },
    { key: 'checkIn', label: 'Check In', render: (r) => r.checkIn || '—' },
    { key: 'checkOut', label: 'Check Out', render: (r) => r.checkOut || 'Active' },
    { key: 'hours', label: 'Hours', sortable: true, render: (r) => (r.hours ? `${r.hours} hrs` : '—') },
    { key: 'status', label: 'Status', render: (r) => <Badge>{r.status}</Badge> },
    ...(canManageAll
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div onClick={(e) => e.stopPropagation()}>
                <WaterPillButton size="sm" variant="danger" onClick={() => setDeleteTarget(r)} title="Delete Attendance Log">
                  <Trash2 className="w-3.5 h-3.5" />
                </WaterPillButton>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance & Time Desk"
        subtitle="Daily check-in/out tracking, monthly calendar, and work-hour summaries"
        badge={todayMine?.checkOut ? 'DAY COMPLETED' : todayMine ? 'CHECKED IN' : 'NOT CHECKED IN'}
        actions={
          <WaterPillButton onClick={handleClock} disabled={Boolean(todayMine?.checkOut)}>
            {!todayMine ? (
              <>
                <LogIn className="w-4 h-4" /> Check In Now
              </>
            ) : !todayMine.checkOut ? (
              <>
                <LogOut className="w-4 h-4" /> Check Out Now
              </>
            ) : (
              <>
                <CalendarCheck className="w-4 h-4" /> Shift Logged
              </>
            )}
          </WaterPillButton>
        }
      />

      <div className="grid sm:grid-cols-3 gap-4">
        <StatCard loading={isFetching} label="My Logged Days" value={myRecords.length} sub="Current records" icon={CalendarCheck} />
        <StatCard loading={isFetching} label="My Total Hours" value={`${totalHours} hrs`} sub="Verified shifts" icon={Clock} />
        <StatCard
          loading={isFetching}
          label="Today's Status"
          value={todayMine ? (todayMine.checkOut ? 'Completed' : `In @ ${todayMine.checkIn}`) : 'Pending'}
          sub={formatDate(todayStr)}
          icon={LogIn}
        />
      </div>

      {/* Monthly Attendance Calendar */}
      <LiquidGlassCard className="space-y-3" loading={isFetching} skeletonLines={4}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">My Monthly Attendance Calendar ({now.toLocaleString('en-IN', { month: 'long', year: 'numeric' })})</h3>
          <span className="text-xs text-[var(--text-secondary)]">Click Check In above to log today</span>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-10 md:grid-cols-15 gap-2">
          {Array.from({ length: daysInMonth }, (_, i) => {
            const day = String(i + 1).padStart(2, '0');
            const dateKey = `${monthPrefix}-${day}`;
            const rec = myRecords.find((r) => r.date === dateKey);
            const isToday = dateKey === todayStr;
            return (
              <div
                key={dateKey}
                title={rec ? `${dateKey}: ${rec.status} (${rec.hours}h)` : dateKey}
                className={`p-2 rounded-xl border text-center text-xs transition ${
                  rec?.status === 'PRESENT'
                    ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                    : rec?.status === 'ON_LEAVE'
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                    : isToday
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                    : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] text-[var(--text-secondary)]'
                }`}
              >
                <div className="font-bold">{i + 1}</div>
                <div className="text-[9px] mt-0.5">{rec ? (rec.status === 'PRESENT' ? 'P' : 'L') : '—'}</div>
              </div>
            );
          })}
        </div>
      </LiquidGlassCard>

      <DataTable
        loading={isFetching}
        columns={columns}
        data={visibleRecords}
        searchableKeys={['employeeName', 'date', 'status']}
        searchPlaceholder="Search attendance logs..."
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Attendance Record"
        message={`Delete attendance log for ${deleteTarget?.employeeName || ''} on ${formatDate(deleteTarget?.date)}?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteAttendance, user, deleteTarget.id);
            toast.success('Attendance Deleted', `${deleteTarget.employeeName} (${formatDate(deleteTarget.date)})`);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
