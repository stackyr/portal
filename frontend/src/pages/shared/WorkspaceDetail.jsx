import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar as CalIcon,
  CheckCircle2,
  Columns3,
  List,
  MessageSquare,
  Paperclip,
  Plus,
  RotateCcw,
  Settings2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { canAccessDivision, hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import UserAvatar from '../../components/shared/UserAvatar';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput, GlassSelect, GlassTextarea } from '../../components/forms/FormControls';
import { DetailPageSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

const COLUMNS = [
  { id: 'TODO', label: 'To Do' },
  { id: 'IN_PROGRESS', label: 'In Progress' },
  { id: 'REVIEW', label: 'Review' },
  { id: 'DONE', label: 'Done' },
];

export default function WorkspaceDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const workspace = db.workspaces.find((w) => w.id === id);
  const [view, setView] = useState('board');
  const [dragTaskId, setDragTaskId] = useState(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [deleteWsOpen, setDeleteWsOpen] = useState(false);
  const [deleteTaskTarget, setDeleteTaskTarget] = useState(null);
  const [wsForm, setWsForm] = useState({
    stage: workspace?.stage || 'ACTIVE_DEVELOPMENT',
    status: workspace?.status || 'IN_PROGRESS',
    deadline: workspace?.deadline || '',
    teamLeaderId: workspace?.teamLeaderId || '',
  });

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assignedTo: workspace?.memberIds?.[0] || user?.id || '',
    priority: 'MEDIUM',
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const isFetching = useFetchLoading([id], 260, false);
  const [creatingTask, wrapCreateTask] = useAsyncSubmit();
  const [savingWs, wrapSaveWs] = useAsyncSubmit();
  const tasks = useMemo(() => db.tasks.filter((t) => t.workspaceId === id), [db.tasks, id]);

  if (isFetching) {
    return <DetailPageSkeleton showAvatar={false} />;
  }

  if (!workspace || !canAccessDivision(user, workspace.division)) {
    return (
      <LiquidGlassCard className="p-8 text-center space-y-3">
        <p className="text-sm font-semibold">Workspace not found or access restricted.</p>
        <WaterPillButton onClick={() => navigate('/workspaces')}>Back to Workspaces</WaterPillButton>
      </LiquidGlassCard>
    );
  }

  const canManageTasks = hasPermission(user, PERMISSIONS.TASK_MANAGE);
  const canManageWorkspace = hasPermission(user, PERMISSIONS.WORKSPACE_MANAGE);
  const isReviewer =
    user?.role === ROLES.FOUNDER ||
    user?.role === ROLES.ADMIN ||
    workspace.teamLeaderId === user?.id;

  const moveTask = async (taskId, nextStatus) => {
    try {
      await runAction(service.updateTaskStatus, user, taskId, nextStatus);
      toast.success('Task Updated', `Moved task to ${nextStatus}.`);
    } catch (err) {
      toast.error('Approval Flow Guard', err.message);
    }
  };

  const handleReviewDecision = async (e, taskId, decision) => {
    e.stopPropagation();
    try {
      await runAction(
        service.reviewTask,
        user,
        taskId,
        decision,
        decision === 'APPROVED' ? 'Approved from Kanban board' : 'Revision requested on Kanban board'
      );
      toast.success(
        decision === 'APPROVED' ? 'Task Approved & Completed' : 'Returned for Revision',
        decision === 'APPROVED' ? 'Task marked DONE.' : 'Moved back to IN_PROGRESS.'
      );
    } catch (err) {
      toast.error('Review Failed', err.message);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    try {
      await runAction(service.createTask, user, { ...taskForm, workspaceId: workspace.id });
      toast.success('Task Created', taskForm.title);
      setTaskModalOpen(false);
      setTaskForm({ ...taskForm, title: '', description: '' });
    } catch (err) {
      toast.error('Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate('/workspaces')}
        className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> All Workspaces
      </button>

      <PageHeader
        title={workspace.name}
        subtitle={`${workspace.description} • Completion: ${workspace.progressPercent}%`}
        badge={`${workspace.division} • ${workspace.stage}`}
        actions={
          <>
            <Tabs
              activeTab={view}
              onChange={setView}
              tabs={[
                { id: 'board', label: 'Board', icon: Columns3 },
                { id: 'list', label: 'List', icon: List },
                { id: 'calendar', label: 'Calendar', icon: CalIcon },
              ]}
            />
            {isReviewer && (
              <WaterPillButton
                variant="ghost"
                onClick={() => {
                  setWsForm({
                    stage: workspace.stage,
                    status: workspace.status,
                    deadline: workspace.deadline,
                    teamLeaderId: workspace.teamLeaderId,
                  });
                  setManageOpen(true);
                }}
              >
                <Settings2 className="w-4 h-4" /> Manage Project
              </WaterPillButton>
            )}
            {canManageTasks && (
              <WaterPillButton onClick={() => setTaskModalOpen(true)}>
                <Plus className="w-4 h-4" /> New Task
              </WaterPillButton>
            )}
            {canManageWorkspace && (
              <WaterPillButton variant="danger" onClick={() => setDeleteWsOpen(true)}>
                <Trash2 className="w-4 h-4" /> Delete Workspace
              </WaterPillButton>
            )}
          </>
        }
      />

      {/* Squad Strip */}
      <LiquidGlassCard padding="0.85rem 1.25rem" className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-[var(--text-secondary)] mr-2">Squad:</span>
        {workspace.memberIds.map((mId) => {
          const emp = db.users.find((u) => u.id === mId);
          if (!emp) return null;
          return (
            <button
              key={mId}
              type="button"
              onClick={() => navigate(`/employees/${emp.id}`)}
              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] text-xs transition cursor-pointer"
            >
              <UserAvatar user={emp} size="xs" />
              <span className="font-semibold">{emp.name}</span>
              <span className="text-[10px] text-[var(--accent-primary)]">({workspace.roleAssignments?.[mId] || emp.designation})</span>
            </button>
          );
        })}
      </LiquidGlassCard>

      {/* KANBAN BOARD VIEW */}
      {view === 'board' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {COLUMNS.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.id);
            return (
              <div
                key={col.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragTaskId) moveTask(dragTaskId, col.id);
                  setDragTaskId(null);
                }}
                className="liquid-glass p-4 space-y-3 min-h-[340px]"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--border-primary)]">
                  <span className="text-xs font-bold uppercase tracking-wider">{col.label}</span>
                  <Badge tone="cyan">{colTasks.length}</Badge>
                </div>

                <div className="space-y-3">
                  {colTasks.map((task) => {
                    const assignee = db.users.find((u) => u.id === task.assignedTo);
                    return (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={() => setDragTaskId(task.id)}
                        onClick={() => navigate(`/tasks/${task.id}`)}
                        className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] cursor-pointer transition space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <Badge>{task.priority}</Badge>
                            {task.status === 'REVIEW' && <Badge tone="amber">AWAITING APPROVAL</Badge>}
                            {task.status === 'IN_PROGRESS' && task.reviewStatus === 'REVISION_REQUIRED' && (
                              <Badge tone="red">REVISION</Badge>
                            )}
                            {task.status === 'DONE' && <Badge tone="emerald">APPROVED</Badge>}
                          </div>
                          <span className="text-[10px] text-[var(--text-secondary)] shrink-0">{formatDate(task.dueDate)}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[var(--text-primary)] leading-snug">{task.title}</h4>
                        <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                          <span>{assignee?.name || 'Unassigned'}</span>
                          <div className="flex items-center gap-2">
                            {task.comments?.length > 0 && (
                              <span className="flex items-center gap-0.5"><MessageSquare className="w-3 h-3" /> {task.comments.length}</span>
                            )}
                            {task.attachments?.length > 0 && (
                              <span className="flex items-center gap-0.5"><Paperclip className="w-3 h-3" /> {task.attachments.length}</span>
                            )}
                          </div>
                        </div>

                        {/* Step-by-step Workflow & Approval Actions */}
                        <div className="pt-1.5 space-y-1.5" onClick={(e) => e.stopPropagation()}>
                          {task.status === 'TODO' && (
                            <WaterPillButton
                              size="sm"
                              variant="ghost"
                              className="w-full"
                              onClick={() => moveTask(task.id, 'IN_PROGRESS')}
                            >
                              Start Work →
                            </WaterPillButton>
                          )}
                          {task.status === 'IN_PROGRESS' && (
                            <WaterPillButton
                              size="sm"
                              className="w-full"
                              onClick={() => moveTask(task.id, 'REVIEW')}
                            >
                              Submit for Review →
                            </WaterPillButton>
                          )}
                          {task.status === 'REVIEW' && isReviewer && (
                            <div className="grid grid-cols-2 gap-1.5">
                              <WaterPillButton
                                size="sm"
                                variant="emerald"
                                onClick={(e) => handleReviewDecision(e, task.id, 'APPROVED')}
                              >
                                <CheckCircle2 className="w-3 h-3" /> Approve
                              </WaterPillButton>
                              <WaterPillButton
                                size="sm"
                                variant="danger"
                                onClick={(e) => handleReviewDecision(e, task.id, 'REVISION')}
                              >
                                <RotateCcw className="w-3 h-3" /> Return
                              </WaterPillButton>
                            </div>
                          )}

                          <select
                            value={task.status}
                            onChange={(e) => moveTask(task.id, e.target.value)}
                            className="w-full text-[11px] px-2 py-1 rounded-xl bg-black/20 border border-[var(--border-primary)] text-[var(--text-secondary)] cursor-pointer"
                          >
                            {COLUMNS.filter((c) => isReviewer || c.id !== 'DONE').map((c) => (
                              <option key={c.id} value={c.id}>
                                Stage: {c.label}
                              </option>
                            ))}
                            {!isReviewer && task.status === 'DONE' && (
                              <option value="DONE">Stage: Done (Approved)</option>
                            )}
                          </select>
                          {canManageTasks && (
                            <WaterPillButton
                              size="sm"
                              variant="danger"
                              className="w-full"
                              onClick={() => setDeleteTaskTarget(task)}
                            >
                              <Trash2 className="w-3 h-3" /> Delete Task
                            </WaterPillButton>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LIST VIEW */}
      {view === 'list' && (
        <LiquidGlassCard className="space-y-2.5">
          {tasks.map((t) => {
            const assignee = db.users.find((u) => u.id === t.assignedTo);
            return (
              <div
                key={t.id}
                onClick={() => navigate(`/tasks/${t.id}`)}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-sm">{t.title}</div>
                  <div className="text-xs text-[var(--text-secondary)]">
                    Assignee: {assignee?.name} • Due {formatDate(t.dueDate)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{t.priority}</Badge>
                  <Badge tone="cyan">{t.status}</Badge>
                </div>
              </div>
            );
          })}
        </LiquidGlassCard>
      )}

      {/* CALENDAR VIEW */}
      {view === 'calendar' && (
        <LiquidGlassCard className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {tasks
            .slice()
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
            .map((t) => (
              <div
                key={t.id}
                onClick={() => navigate(`/tasks/${t.id}`)}
                className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] cursor-pointer space-y-1.5"
              >
                <div className="text-xs font-bold text-[var(--accent-primary)]">{formatDate(t.dueDate)}</div>
                <div className="text-sm font-semibold">{t.title}</div>
                <Badge tone="cyan">{t.status}</Badge>
              </div>
            ))}
        </LiquidGlassCard>
      )}

      <GlassModal open={taskModalOpen} onClose={() => setTaskModalOpen(false)} title="Create Kanban Task">
        <form onSubmit={wrapCreateTask(handleCreateTask)} className="space-y-4">
          <GlassInput label="Task Title" required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} />
          <GlassTextarea label="Description" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} />
          <div className="grid sm:grid-cols-3 gap-3">
            <GlassSelect label="Assignee" value={taskForm.assignedTo} onChange={(e) => setTaskForm({ ...taskForm, assignedTo: e.target.value })}>
              {workspace.memberIds.map((mId) => {
                const emp = db.users.find((u) => u.id === mId);
                return emp ? (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ) : null;
              })}
            </GlassSelect>
            <GlassSelect label="Priority" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </GlassSelect>
            <GlassInput label="Due Date" type="date" value={taskForm.dueDate} onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setTaskModalOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={creatingTask}>Create Task</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <GlassModal open={manageOpen} onClose={() => setManageOpen(false)} title={`Manage Project — ${workspace.name}`}>
        <form
          onSubmit={wrapSaveWs(async (e) => {
            e.preventDefault();
            try {
              await runAction(service.updateWorkspace, user, workspace.id, wsForm);
              toast.success('Project Updated', `${workspace.name} updated & squad notified.`);
              setManageOpen(false);
            } catch (err) {
              toast.error('Update Failed', err.message);
            }
          })}
          className="space-y-4"
        >
          <div className="grid sm:grid-cols-2 gap-3">
            <GlassSelect label="Project Stage" value={wsForm.stage} onChange={(e) => setWsForm({ ...wsForm, stage: e.target.value })}>
              <option value="REQUIREMENT_INTAKE">REQUIREMENT_INTAKE</option>
              <option value="PLANNING">PLANNING</option>
              <option value="ACTIVE_DEVELOPMENT">ACTIVE_DEVELOPMENT</option>
              <option value="CLOSED_TESTING">CLOSED_TESTING</option>
              <option value="COMPLETED">COMPLETED</option>
            </GlassSelect>
            <GlassSelect label="Project Status" value={wsForm.status} onChange={(e) => setWsForm({ ...wsForm, status: e.target.value })}>
              <option value="DRAFT">DRAFT</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="ON_HOLD">ON_HOLD</option>
              <option value="COMPLETED">COMPLETED</option>
            </GlassSelect>
            <GlassInput label="Deadline" type="date" value={wsForm.deadline} onChange={(e) => setWsForm({ ...wsForm, deadline: e.target.value })} />
            <GlassSelect label="Team Leader" value={wsForm.teamLeaderId} onChange={(e) => setWsForm({ ...wsForm, teamLeaderId: e.target.value })}>
              {workspace.memberIds.map((mId) => {
                const emp = db.users.find((u) => u.id === mId);
                return emp ? (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} ({emp.role})
                  </option>
                ) : null;
              })}
            </GlassSelect>
          </div>
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setManageOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={savingWs}>Save Project Settings</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={deleteWsOpen}
        onClose={() => setDeleteWsOpen(false)}
        title="Delete Workspace"
        message={`Delete "${workspace.name}" and all ${tasks.length} task(s)? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await runAction(service.deleteWorkspace, user, workspace.id);
            toast.success('Workspace Deleted', workspace.name);
            navigate('/workspaces');
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTaskTarget)}
        onClose={() => setDeleteTaskTarget(null)}
        title="Delete Task"
        message={`Delete task "${deleteTaskTarget?.title || ''}"?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTaskTarget) return;
          try {
            await runAction(service.deleteTask, user, deleteTaskTarget.id);
            toast.success('Task Deleted', deleteTaskTarget.title);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
