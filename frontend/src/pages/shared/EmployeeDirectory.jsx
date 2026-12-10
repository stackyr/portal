import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Phone, Plus, Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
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
import DataTable from '../../components/tables/DataTable';
import WaterPillButton from '../../components/glass/WaterPillButton';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';
import Badge from '../../components/ui/Badge';
import ConfirmDialog from '../../components/modals/ConfirmDialog';

export default function EmployeeDirectory() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { division } = useDivision();
  const { toast } = useToast();

  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const isFetching = useFetchLoading([roleFilter, statusFilter], 240, false);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [creatingEmployee, wrapCreateEmployee] = useAsyncSubmit();
  const isFounder = user?.role === ROLES.FOUNDER;

  const [form, setForm] = useState({
    name: '',
    email: '',
    designation: 'Frontend Developer',
    role: ROLES.STAFF,
    division: 'WEB',
    baseSalary: 75000,
    phone: '+91 98200 12000',
    profileImage: '',
  });

  const canManage = hasPermission(user, PERMISSIONS.EMPLOYEE_MANAGE);

  const employees = useMemo(() => {
    return (db.users || []).filter((emp) => {
      if (!canViewEmployeeProfile(user, emp, db.workspaces)) return false;
      if (
        user.role !== ROLES.STAFF &&
        division !== 'ALL' &&
        emp.division !== 'ALL' &&
        emp.division !== division
      ) {
        return false;
      }
      if (roleFilter !== 'ALL' && emp.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && emp.status !== statusFilter) return false;
      return true;
    });
  }, [db.users, db.workspaces, user, division, roleFilter, statusFilter]);

  const relationTag = (emp) => {
    if (emp.id === user.id) return { label: 'YOU', tone: 'cyan' };
    if (emp.role === ROLES.FOUNDER) return { label: 'FOUNDER', tone: 'purple' };
    if (emp.role === ROLES.HR) return { label: 'HR LEAD', tone: 'emerald' };
    const shared = (db.workspaces || []).some(
      (w) => w.memberIds.includes(user.id) && w.memberIds.includes(emp.id)
    );
    if (shared) return { label: 'TEAMMATE', tone: 'indigo' };
    return null;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const created = await runAction(service.createEmployee, user, {
        ...form,
        assignedDivisions: form.division === 'ALL' ? ['WEB', 'APPS'] : [form.division],
      });
      toast.success(
        'Employee Onboarded',
        `${created.name} (${created.employeeId}) added. They can use "Create Password" with Email OTP on the login page.`
      );
      setModalOpen(false);
      setForm({
        name: '',
        email: '',
        designation: 'Frontend Developer',
        role: ROLES.STAFF,
        division: 'WEB',
        baseSalary: 75000,
        phone: '+91 98200 12000',
        profileImage: '',
      });
    } catch (err) {
      toast.error('Onboarding Failed', err.message);
    }
  };

  const columns = [
    {
      key: 'employeeId',
      label: 'ID',
      sortable: true,
      render: (r) => <span className="font-mono text-xs text-[var(--accent-primary)]">{r.employeeId}</span>,
    },
    {
      key: 'name',
      label: 'Member',
      sortable: true,
      render: (r) => {
        const tag = relationTag(r);
        return (
          <div className="flex items-center gap-2.5">
            <UserAvatar user={r} size="md" />
            <div>
              <div className="font-semibold text-sm flex items-center gap-1.5">
                <span>{r.name}</span>
                {tag && <Badge tone={tag.tone}>{tag.label}</Badge>}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">{r.email}</div>
            </div>
          </div>
        );
      },
    },
    { key: 'designation', label: 'Designation', sortable: true },
    { key: 'phone', label: 'Phone', render: (r) => <span className="text-xs">{r.phone}</span> },
    { key: 'role', label: 'Role', sortable: true, render: (r) => <Badge tone="indigo">{r.role}</Badge> },
    { key: 'division', label: 'Division', sortable: true, render: (r) => <Badge tone="cyan">{r.division}</Badge> },
    {
      key: 'baseSalary',
      label: 'Base Salary',
      sortable: true,
      render: (r) =>
        canViewEmployeeSalary(user, r) ? (
          <span className="font-semibold">{formatINR(r.baseSalary)}</span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
            <Lock className="w-3 h-3" /> Restricted
          </span>
        ),
    },
    { key: 'status', label: 'Status', sortable: true, render: (r) => <Badge>{r.status}</Badge> },
    { key: 'joinedAt', label: 'Joined', sortable: true, render: (r) => formatDate(r.joinedAt) },
    ...(isFounder
      ? [
          {
            key: 'actions',
            label: 'Actions',
            render: (r) =>
              r.id !== user.id && r.role !== ROLES.FOUNDER ? (
                <div onClick={(e) => e.stopPropagation()}>
                  <WaterPillButton
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteTarget(r)}
                    title="Delete Employee"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </WaterPillButton>
                </div>
              ) : null,
          },
        ]
      : []),
  ];

  // Key leadership & team photo cards
  const spotlightPeople = useMemo(() => {
    return employees.filter((e) => {
      if (user.role === ROLES.STAFF) return true;
      return e.role === ROLES.FOUNDER || e.role === ROLES.HR || e.id === user.id;
    });
  }, [employees, user]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={user.role === ROLES.STAFF ? 'My Team, Founder & HR' : 'Employee Directory'}
        subtitle={
          user.role === ROLES.STAFF
            ? 'View your squad teammates, Founder, and HR contacts with profile details (salaries remain private)'
            : 'Manage personnel, roles, division assignments, and employment statuses'
        }
        badge={`${employees.length} MEMBERS`}
        actions={
          canManage && (
            <WaterPillButton onClick={() => setModalOpen(true)}>
              <UserPlus className="w-4 h-4" /> Add Employee
            </WaterPillButton>
          )
        }
      />

      {/* Profile Photo Cards for Team, Founder & HR */}
      {isFetching ? (
        <CardGridSkeleton
          count={4}
          colsClass="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          showAvatar
        />
      ) : spotlightPeople.length > 0 && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {spotlightPeople.map((person) => {
            const tag = relationTag(person);
            return (
              <LiquidGlassCard
                key={person.id}
                hover
                onClick={() => navigate(`/employees/${person.id}`)}
                className="space-y-3"
              >
                <div className="flex items-center gap-3">
                  <UserAvatar user={person} size="lg" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-sm truncate">{person.name}</span>
                      {tag && <Badge tone={tag.tone}>{tag.label}</Badge>}
                    </div>
                    <p className="text-xs text-[var(--accent-primary)] truncate">{person.designation}</p>
                    <p className="text-[11px] text-[var(--text-secondary)] font-mono">{person.employeeId}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-[var(--border-primary)] space-y-1 text-xs text-[var(--text-secondary)]">
                  <div className="flex items-center gap-1.5 truncate">
                    <Mail className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    <span className="truncate">{person.email}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Phone className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    <span>{person.phone}</span>
                  </div>
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}

      <DataTable
        loading={isFetching}
        columns={columns}
        data={employees}
        searchableKeys={['name', 'email', 'employeeId', 'designation']}
        searchPlaceholder="Search name, STK ID, email, designation..."
        onRowClick={(row) => navigate(`/employees/${row.id}`)}
        actionsSlot={
          <>
            <GlassSelect value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-36">
              <option value="ALL">All Roles</option>
              {Object.values(ROLES).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </GlassSelect>
            <GlassSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="ON_LEAVE">ON_LEAVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </GlassSelect>
          </>
        }
      />

      <GlassModal open={modalOpen} onClose={() => setModalOpen(false)} title="Onboard New Employee" subtitle="Auto-generates STK employee ID and audit log entry">
        <form onSubmit={wrapCreateEmployee(handleCreate)} className="space-y-4">
          <ProfilePhotoPicker
            user={{ name: form.name || 'New Staff', profileImage: form.profileImage }}
            onChange={(url) => setForm({ ...form, profileImage: url })}
          />
          <div className="grid sm:grid-cols-2 gap-4">
            <GlassInput label="Full Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <GlassInput label="Work Email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <GlassInput label="Designation" required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
            <GlassInput label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <GlassSelect label="System Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              {Object.values(ROLES).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </GlassSelect>
            <GlassSelect label="Division" value={form.division} onChange={(e) => setForm({ ...form, division: e.target.value })}>
              <option value="WEB">STACKYR Web</option>
              <option value="APPS">STACKYR Apps</option>
              <option value="ALL">ALL Divisions</option>
            </GlassSelect>
            <GlassInput
              label="Monthly Base Salary (INR)"
              type="number"
              min={0}
              required
              value={form.baseSalary}
              onChange={(e) => setForm({ ...form, baseSalary: e.target.value })}
            />
          </div>
          <div className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-xs text-[var(--text-secondary)]">
            No initial password needed here — the onboarded member clicks{' '}
            <strong className="text-[var(--text-primary)]">Create Password</strong> on the Login page to verify via Email OTP and choose their own password.
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <WaterPillButton variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </WaterPillButton>
            <WaterPillButton type="submit" loading={creatingEmployee}>
              <Plus className="w-4 h-4" /> Create Employee
            </WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Employee"
        message={`Remove ${deleteTarget?.name || ''} (${deleteTarget?.email || ''}) from the portal? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteEmployee, user, deleteTarget.id);
            toast.success('Employee Deleted', deleteTarget.name);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
