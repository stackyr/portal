import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, Layers, Plus, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { canAccessDivision, hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput, GlassSelect, GlassTextarea } from '../../components/forms/FormControls';
import SearchInput from '../../components/ui/SearchInput';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function TeamWorkspace() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { division } = useDivision();
  const { toast } = useToast();

  const canCreate = hasPermission(user, PERMISSIONS.WORKSPACE_MANAGE);
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const isFetching = useFetchLoading([], 260);
  const [creatingWorkspace, wrapCreateWorkspace] = useAsyncSubmit();

  const [form, setForm] = useState({
    name: '',
    description: '',
    division: division === 'APPS' ? 'APPS' : 'WEB',
    clientOrAppInfo: '',
    teamLeaderId: user?.id || '',
    deadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    memberIds: [],
  });

  const workspaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (db.workspaces || []).filter((ws) => {
      if (!canAccessDivision(user, ws.division)) return false;
      if (division !== 'ALL' && ws.division !== division) return false;
      if (user.role === ROLES.STAFF && !ws.memberIds.includes(user.id)) return false;
      if (q && !ws.name.toLowerCase().includes(q) && !ws.clientOrAppInfo.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.workspaces, user, division, query]);

  const toggleMember = (id) => {
    setForm((prev) => ({
      ...prev,
      memberIds: prev.memberIds.includes(id)
        ? prev.memberIds.filter((m) => m !== id)
        : [...prev.memberIds, id],
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const roleAssignments = {};
      form.memberIds.forEach((id) => {
        const emp = db.users.find((u) => u.id === id);
        if (emp) roleAssignments[id] = emp.designation;
      });
      if (form.teamLeaderId) roleAssignments[form.teamLeaderId] = 'Project Lead';

      const ws = await runAction(service.createWorkspace, user, {
        ...form,
        memberIds: Array.from(new Set([form.teamLeaderId, ...form.memberIds].filter(Boolean))),
        roleAssignments,
      });
      toast.success('Workspace Generated', `${ws.name} (${ws.division}) is ready with a Kanban board.`);
      setCreateOpen(false);
      setForm({ ...form, name: '', description: '', clientOrAppInfo: '', memberIds: [] });
    } catch (err) {
      toast.error('Creation Failed', err.message);
    }
  };

  const eligibleMembers = db.users.filter((u) => u.division === 'ALL' || u.division === form.division);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Workspaces & Squads"
        subtitle="Smart Project Groups (Web) & Mobile App Squads with dedicated Kanban boards"
        badge={`${workspaces.length} WORKSPACES`}
        actions={
          canCreate && (
            <WaterPillButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> Smart Squad Generator
            </WaterPillButton>
          )
        }
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search project or squad..." className="sm:w-80" />
      </div>

      {isFetching ? (
        <CardGridSkeleton count={6} />
      ) : workspaces.length === 0 ? (
        <EmptyState icon={Layers} title="No authorized workspaces" description="No project groups match your current division or assignment." />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {workspaces.map((ws) => {
            const leader = db.users.find((u) => u.id === ws.teamLeaderId);
            const taskCount = db.tasks.filter((t) => t.workspaceId === ws.id).length;
            return (
              <LiquidGlassCard key={ws.id} hover onClick={() => navigate(`/workspaces/${ws.id}`)} className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <Badge tone={ws.division === 'APPS' ? 'indigo' : 'cyan'}>{ws.division}</Badge>
                    <Badge>{ws.stage}</Badge>
                  </div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">{ws.name}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">{ws.description}</p>
                </div>

                <div className="space-y-3 pt-2 border-t border-[var(--border-primary)]">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[var(--text-secondary)]">Completion</span>
                      <span className="font-bold text-[var(--accent-primary)]">{ws.progressPercent}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${ws.progressPercent}%`,
                          background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {ws.memberIds.length} members • {taskCount} tasks
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> {formatDate(ws.deadline)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
                    <span>Lead: {leader?.name || 'Assigned'}</span>
                    {canCreate && (
                      <WaterPillButton
                        size="sm"
                        variant="danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(ws);
                        }}
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </WaterPillButton>
                    )}
                  </div>
                </div>
              </LiquidGlassCard>
            );
          })}
        </div>
      )}

      {/* Smart Squad Generator Modal */}
      <GlassModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Smart Team & Squad Generator"
        subtitle="Automatically generates a workspace with designation-mapped squad roles & Kanban board"
      >
        <form onSubmit={wrapCreateWorkspace(handleCreate)} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <GlassInput
              label="Workspace / Project Name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. NovaPay Web Platform"
            />
            <GlassSelect
              label="Division"
              value={form.division}
              onChange={(e) => setForm({ ...form, division: e.target.value, memberIds: [] })}
            >
              {canAccessDivision(user, 'WEB') && <option value="WEB">STACKYR Web (Project Group)</option>}
              {canAccessDivision(user, 'APPS') && <option value="APPS">STACKYR Apps (Mobile Squad)</option>}
            </GlassSelect>
            <GlassInput
              label={form.division === 'APPS' ? 'Target App Name / ID' : 'Client Organization'}
              value={form.clientOrAppInfo}
              onChange={(e) => setForm({ ...form, clientOrAppInfo: e.target.value })}
            />
            <GlassInput
              label="Target Deadline"
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>

          <GlassTextarea
            label="Scope & Objectives"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />

          <GlassSelect
            label="Project / Squad Leader"
            value={form.teamLeaderId}
            onChange={(e) => setForm({ ...form, teamLeaderId: e.target.value })}
          >
            {eligibleMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — {m.designation}
              </option>
            ))}
          </GlassSelect>

          <div className="space-y-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Assign Squad Members by Designation</span>
            <div className="grid sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto glass-scroll">
              {eligibleMembers.map((m) => {
                const selected = form.memberIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMember(m.id)}
                    className={`p-2.5 rounded-2xl border text-left text-xs transition cursor-pointer ${
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15'
                        : 'border-[var(--border-primary)] bg-[var(--surface-secondary)]'
                    }`}
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{m.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{m.designation}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <WaterPillButton variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={creatingWorkspace}>Generate Workspace</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Workspace"
        message={`Delete workspace "${deleteTarget?.name || ''}" and all of its tasks? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteWorkspace, user, deleteTarget.id);
            toast.success('Workspace Deleted', deleteTarget.name);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
