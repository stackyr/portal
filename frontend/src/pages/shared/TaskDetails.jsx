import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import { DetailPageSkeleton } from '../../components/ui/LoadingSkeleton';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

const FLOW_STEPS = [
  { id: 'TODO', label: '1. To Do' },
  { id: 'IN_PROGRESS', label: '2. In Progress' },
  { id: 'REVIEW', label: '3. Review Gate' },
  { id: 'DONE', label: '4. Approved Done' },
];

export default function TaskDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();
  const [comment, setComment] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const isFetching = useFetchLoading([id], 240, false);
  const [postingComment, wrapPostComment] = useAsyncSubmit();

  if (isFetching) {
    return <DetailPageSkeleton showAvatar={false} />;
  }

  const task = db.tasks.find((t) => t.id === id);
  if (!task) {
    return (
      <LiquidGlassCard className="p-8 text-center">
        <p className="text-sm">Task not found.</p>
      </LiquidGlassCard>
    );
  }
  const workspace = db.workspaces.find((w) => w.id === task.workspaceId);
  const assignee = db.users.find((u) => u.id === task.assignedTo);
  const reviewer = task.reviewedBy ? db.users.find((u) => u.id === task.reviewedBy) : null;

  const isReviewer =
    user?.role === ROLES.FOUNDER ||
    user?.role === ROLES.ADMIN ||
    workspace?.teamLeaderId === user?.id;

  const currentIdx = FLOW_STEPS.findIndex((s) => s.id === task.status);

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) return;
    await runAction(service.addTaskComment, user, task.id, comment);
    setComment('');
    toast.success('Comment Added', 'Updated task thread.');
  };

  const handleTransition = async (nextStatus, note = '') => {
    try {
      await runAction(service.updateTaskStatus, user, task.id, nextStatus, note);
      setReviewNote('');
      toast.success('Workflow Updated', `Moved task to ${nextStatus}`);
    } catch (err) {
      toast.error('Approval Flow Guard', err.message);
    }
  };

  const handleReview = async (decision) => {
    try {
      await runAction(service.reviewTask, user, task.id, decision, reviewNote);
      setReviewNote('');
      toast.success(
        decision === 'APPROVED' ? 'Task Approved' : 'Returned for Revision',
        decision === 'APPROVED' ? 'Marked DONE and updated workspace progress.' : 'Sent back to IN_PROGRESS.'
      );
    } catch (err) {
      toast.error('Review Blocked', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate(`/workspaces/${task.workspaceId}`)}
        className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Back to {workspace?.name || 'Workspace'}
      </button>

      <PageHeader
        title={task.title}
        subtitle={`Assigned to ${assignee?.name || 'Team'} • Due ${formatDate(task.dueDate)}`}
        badge={`${task.priority} • ${task.status}`}
        actions={
          hasPermission(user, PERMISSIONS.TASK_MANAGE) && (
            <WaterPillButton variant="danger" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="w-4 h-4" /> Delete Task
            </WaterPillButton>
          )
        }
      />

      {/* Step-by-Step Completion & Approval Stepper */}
      <LiquidGlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            <ShieldCheck className="w-4 h-4" /> Task Review & Approval Flow
          </div>
          {task.reviewStatus && task.reviewStatus !== 'NONE' && (
            <Badge
              tone={
                task.reviewStatus === 'APPROVED'
                  ? 'emerald'
                  : task.reviewStatus === 'REVISION_REQUIRED'
                  ? 'red'
                  : 'amber'
              }
            >
              {task.reviewStatus}
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {FLOW_STEPS.map((step, idx) => {
            const active = idx === currentIdx;
            const passed = idx < currentIdx;
            return (
              <div
                key={step.id}
                className={`p-3 rounded-2xl border text-center text-xs font-semibold transition ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
                    : passed
                    ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-[var(--border-primary)] bg-[var(--surface-secondary)] text-[var(--text-secondary)] opacity-70'
                }`}
              >
                {step.label}
              </div>
            );
          })}
        </div>

        {/* Contextual Workflow Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[var(--border-primary)]">
          <div className="text-xs text-[var(--text-secondary)]">
            {task.status === 'TODO' && 'Ready to start implementation.'}
            {task.status === 'IN_PROGRESS' &&
              (task.reviewComment
                ? `Revision Note: "${task.reviewComment}"`
                : 'Complete your work and submit to Review for Lead/Admin/Founder approval.')}
            {task.status === 'REVIEW' &&
              (isReviewer
                ? 'Review deliverables below and Approve to DONE or Return for revision.'
                : 'Awaiting Project Lead / Admin / Founder review approval.')}
            {task.status === 'DONE' &&
              `Approved & completed${reviewer ? ` by ${reviewer.name}` : ''}${task.reviewedAt ? ` on ${formatDate(task.reviewedAt)}` : ''}.`}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {task.status === 'TODO' && (
              <WaterPillButton size="sm" onClick={() => handleTransition('IN_PROGRESS')}>
                Start Work <ArrowRight className="w-3.5 h-3.5" />
              </WaterPillButton>
            )}

            {task.status === 'IN_PROGRESS' && (
              <>
                <GlassInput
                  className="w-56"
                  placeholder="Deliverable summary (optional)"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                />
                <WaterPillButton size="sm" onClick={() => handleTransition('REVIEW', reviewNote)}>
                  Submit for Review <ArrowRight className="w-3.5 h-3.5" />
                </WaterPillButton>
              </>
            )}

            {task.status === 'REVIEW' && isReviewer && (
              <>
                <GlassInput
                  className="w-56"
                  placeholder="Approval or revision note..."
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                />
                <WaterPillButton size="sm" variant="danger" onClick={() => handleReview('REVISION')}>
                  <RotateCcw className="w-3.5 h-3.5" /> Request Revision
                </WaterPillButton>
                <WaterPillButton size="sm" variant="emerald" onClick={() => handleReview('APPROVED')}>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Mark DONE
                </WaterPillButton>
              </>
            )}
          </div>
        </div>
      </LiquidGlassCard>

      <div className="grid lg:grid-cols-3 gap-6">
        <LiquidGlassCard className="lg:col-span-2 space-y-5">
          <div>
            <h3 className="text-sm font-bold mb-1">Description</h3>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{task.description || 'No description provided.'}</p>
          </div>

          <div className="pt-4 border-t border-[var(--border-primary)] space-y-3">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[var(--accent-primary)]" /> Discussion ({task.comments?.length || 0})
            </h3>
            <div className="space-y-2">
              {(task.comments || []).map((c) => {
                const author = db.users.find((u) => u.id === c.authorId);
                return (
                  <div key={c.id} className="p-3 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)]">
                    <div className="flex justify-between text-xs mb-1">
                      <span className="font-semibold">{author?.name || 'Member'}</span>
                      <span className="text-[var(--text-secondary)]">{formatDate(c.createdAt, true)}</span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">{c.text}</p>
                  </div>
                );
              })}
            </div>

            <form onSubmit={wrapPostComment(handleAddComment)} className="flex gap-2">
              <GlassInput
                className="flex-1"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Write a task update or review note..."
              />
              <WaterPillButton type="submit" loading={postingComment} loadingText="Posting...">
                <Send className="w-4 h-4" /> Post
              </WaterPillButton>
            </form>
          </div>
        </LiquidGlassCard>

        <LiquidGlassCard className="space-y-4">
          <GlassSelect
            label="Kanban Stage"
            value={task.status}
            onChange={(e) => handleTransition(e.target.value)}
          >
            <option value="TODO">TODO</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="REVIEW">REVIEW</option>
            {(isReviewer || task.status === 'DONE') && <option value="DONE">DONE (Approved)</option>}
          </GlassSelect>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2 flex items-center gap-1">
              <Paperclip className="w-3.5 h-3.5" /> Attachments
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {(task.attachments || []).map((att) => (
                <Badge key={att} tone="indigo">{att}</Badge>
              ))}
              {(!task.attachments || task.attachments.length === 0) && (
                <span className="text-xs text-[var(--text-secondary)]">None</span>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-primary)]">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-2">Activity History</h4>
            <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
              {(task.activityHistory || []).map((h, idx) => (
                <li key={idx}>• {h}</li>
              ))}
            </ul>
          </div>
        </LiquidGlassCard>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete Task"
        message={`Delete task "${task.title}"? This action cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={async () => {
          try {
            await runAction(service.deleteTask, user, task.id);
            toast.success('Task Deleted', task.title);
            navigate(`/workspaces/${task.workspaceId}`);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
