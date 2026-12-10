import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Lock, Save, ShieldAlert, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, formatINR } from '../../utils/calculations';
import {
  canViewEmployeeProfile,
  canViewEmployeeSalary,
  hasPermission,
  PERMISSIONS,
  ROLES,
} from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import UserAvatar from '../../components/shared/UserAvatar';
import ProfilePhotoPicker from '../../components/shared/ProfilePhotoPicker';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { DetailPageSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function EmployeeProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, refreshCurrentUser } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const target = db.users.find((u) => u.id === id) || db.users[0];
  const canEdit = hasPermission(user, PERMISSIONS.EMPLOYEE_MANAGE);
  const canDeleteEmployee =
    user?.role === ROLES.FOUNDER && target?.id !== user?.id && target?.role !== ROLES.FOUNDER;
  const canEditTargetEmail =
    (user?.role === ROLES.FOUNDER || (user?.role === ROLES.ADMIN && target?.role !== ROLES.FOUNDER));
  const canSeeSalary = canViewEmployeeSalary(user, target);
  const canSeeProfile = canViewEmployeeProfile(user, target, db.workspaces);
  const canSeeAttendance =
    user?.id === target.id || hasPermission(user, PERMISSIONS.ATTENDANCE_MANAGE);

  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const isFetching = useFetchLoading([id], 260, false);
  const [savingProfile, wrapSaveProfile] = useAsyncSubmit();
  const [form, setForm] = useState({
    name: target.name,
    email: target.email,
    designation: target.designation,
    division: target.division,
    status: target.status,
    baseSalary: target.baseSalary,
    role: target.role,
    profileImage: target.profileImage || '',
  });

  useEffect(() => {
    setForm({
      name: target.name,
      email: target.email,
      designation: target.designation,
      division: target.division,
      status: target.status,
      baseSalary: target.baseSalary,
      role: target.role,
      profileImage: target.profileImage || '',
    });
    setEditing(false);
  }, [target.id, target.name, target.email, target.designation, target.division, target.status, target.baseSalary, target.role, target.profileImage]);

  if (isFetching) {
    return <DetailPageSkeleton showAvatar />;
  }

  if (!canSeeProfile) {
    return (
      <LiquidGlassCard className="max-w-lg mx-auto my-12 p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center bg-red-500/15 border border-red-400/30 text-red-400">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold">Profile Restricted</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          You can view your own profile, your assigned squad teammates, Founder, and HR contacts.
        </p>
        <WaterPillButton onClick={() => navigate('/employees')}>Back to Directory</WaterPillButton>
      </LiquidGlassCard>
    );
  }

  const assignedWorkspaces = db.workspaces.filter((w) => w.memberIds.includes(target.id));
  const recentAttendance = db.attendance.filter((a) => a.userId === target.id).slice(0, 6);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...form,
        baseSalary: Number(form.baseSalary),
      };
      if (!canEditTargetEmail) {
        delete payload.email;
      }
      await runAction(service.updateEmployee, user, target.id, payload);
      if (target.id === user.id) await refreshCurrentUser();
      toast.success('Profile Updated', `Saved changes for ${form.name || target.name}.`);
      setEditing(false);
    } catch (err) {
      toast.error('Update Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/employees')}
        className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Directory
      </button>

      <PageHeader
        title={target.name}
        subtitle={`${target.employeeId} • ${target.designation} • Joined ${formatDate(target.joinedAt)}`}
        badge={target.role}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <WaterPillButton variant="ghost" onClick={() => setEditing((v) => !v)}>
                {editing ? 'Cancel Edit' : 'Edit Profile'}
              </WaterPillButton>
            )}
            {canDeleteEmployee && (
              <WaterPillButton variant="danger" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="w-4 h-4" /> Remove Employee
              </WaterPillButton>
            )}
          </div>
        }
      />

      <div className="grid lg:grid-cols-3 gap-6">
        <LiquidGlassCard className="space-y-4">
          <div className="flex items-center gap-3.5">
            <UserAvatar user={target} size="xl" />
            <div className="min-w-0">
              <div className="text-base font-bold truncate">{target.name}</div>
              <div className="text-xs text-[var(--text-secondary)] truncate">{target.email}</div>
              <div className="flex gap-1.5 mt-1.5 flex-wrap">
                <Badge>{target.status}</Badge>
                <Badge tone="cyan">{target.division}</Badge>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-primary)] space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Phone</span>
              <span>{target.phone}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">2FA Enforced</span>
              <span>{target.twoFactorEnabled ? 'Enabled' : 'Optional'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-[var(--text-secondary)]">Base Salary</span>
              {canSeeSalary ? (
                <span className="font-bold text-emerald-400">{formatINR(target.baseSalary)} / mo</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                  <Lock className="w-3 h-3" /> Private
                </span>
              )}
            </div>
          </div>

          {editing && (
            <form onSubmit={wrapSaveProfile(handleSave)} className="pt-4 border-t border-[var(--border-primary)] space-y-3">
              <ProfilePhotoPicker
                user={{ ...target, profileImage: form.profileImage }}
                onChange={(url) => setForm({ ...form, profileImage: url })}
              />
              <GlassInput label="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              {canEditTargetEmail && (
                <GlassInput
                  label="Login Email ID"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              )}
              <GlassInput label="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
              <GlassSelect label="Division" value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })}>
                <option value="WEB">WEB</option>
                <option value="APPS">APPS</option>
                <option value="ALL">ALL</option>
              </GlassSelect>
              <GlassSelect label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="ON_LEAVE">ON_LEAVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </GlassSelect>
              {user.role === ROLES.FOUNDER && (
                <GlassSelect label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  {Object.values(ROLES).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </GlassSelect>
              )}
              {hasPermission(user, PERMISSIONS.SALARY_MANAGE) && (
                <GlassInput
                  label="Base Salary (INR)"
                  type="number"
                  value={form.baseSalary}
                  onChange={(e) => setForm({ ...form, baseSalary: e.target.value })}
                />
              )}
              <WaterPillButton type="submit" className="w-full" loading={savingProfile}>
                <Save className="w-4 h-4" /> Save Profile
              </WaterPillButton>
            </form>
          )}
        </LiquidGlassCard>

        <LiquidGlassCard className="lg:col-span-2 space-y-5">
          <div>
            <h3 className="text-base font-bold mb-3">Assigned Project Workspaces & Squads</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              {assignedWorkspaces.map((ws) => (
                <div
                  key={ws.id}
                  onClick={() => navigate(`/workspaces/${ws.id}`)}
                  className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] cursor-pointer transition"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{ws.name}</span>
                    <Badge tone="cyan">{ws.division}</Badge>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">
                    Role: {ws.roleAssignments?.[target.id] || 'Member'} • {ws.progressPercent}% complete
                  </div>
                </div>
              ))}
              {assignedWorkspaces.length === 0 && (
                <p className="text-xs text-[var(--text-secondary)]">No active workspace assignments.</p>
              )}
            </div>
          </div>

          {canSeeAttendance && (
            <div className="pt-4 border-t border-[var(--border-primary)]">
              <h3 className="text-base font-bold mb-3">Recent Attendance Records</h3>
              <div className="space-y-2">
                {recentAttendance.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-xs"
                  >
                    <span>{formatDate(a.date)}</span>
                    <span>
                      In: {a.checkIn || '—'} • Out: {a.checkOut || 'Active'}
                    </span>
                    <Badge>{a.status}</Badge>
                  </div>
                ))}
                {recentAttendance.length === 0 && (
                  <p className="text-xs text-[var(--text-secondary)]">No attendance logs recorded yet.</p>
                )}
              </div>
            </div>
          )}
        </LiquidGlassCard>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Employee"
        message={`Remove ${target.name} (${target.email}) from the portal? They will immediately lose access.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await runAction(service.deleteEmployee, user, target.id);
            toast.success('Employee Deleted', target.name);
            navigate('/employees');
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
