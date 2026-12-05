import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Blocks,
  CalendarCheck,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  FileSpreadsheet,
  History,
  Rocket,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, formatINR } from '../../utils/calculations';
import {
  canAccessApprovalsHub,
  canAccessDivision,
  hasPermission,
  PERMISSIONS,
  ROLES,
} from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import StatCard from '../../components/shared/StatCard';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import UserAvatar from '../../components/shared/UserAvatar';
import { GlassInput } from '../../components/forms/FormControls';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function ApprovalsCenter() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { division } = useDivision();
  const { toast } = useToast();

  const [tab, setTab] = useState('ALL');
  const [notesMap, setNotesMap] = useState({});
  const isFetching = useFetchLoading([tab], 220);

  const canAccess = canAccessApprovalsHub(user, db.workspaces);
  const canLibraryApprove = hasPermission(user, PERMISSIONS.LIBRARY_PUBLISH);
  const canLeaveApprove = hasPermission(user, PERMISSIONS.LEAVE_APPROVE);
  const canPayrollApprove = hasPermission(user, PERMISSIONS.PAYROLL_APPROVE);
  const canQuoteApprove = hasPermission(user, PERMISSIONS.QUOTATION_APPROVE);
  const canReleaseApprove = hasPermission(user, PERMISSIONS.RELEASE_APPROVE);

  const isLeadForWorkspace = (ws) =>
    user?.role === ROLES.FOUNDER ||
    user?.role === ROLES.ADMIN ||
    (ws && ws.teamLeaderId === user?.id);

  // 1. Task completion approvals (status === 'REVIEW')
  const pendingTasks = useMemo(() => {
    return (db.tasks || []).filter((t) => {
      if (t.status !== 'REVIEW') return false;
      const ws = (db.workspaces || []).find((w) => w.id === t.workspaceId);
      if (ws && !canAccessDivision(user, ws.division)) return false;
      if (ws && division !== 'ALL' && ws.division !== division) return false;
      return isLeadForWorkspace(ws);
    });
  }, [db.tasks, db.workspaces, user, division]);

  // 2. Modular / Starter library approvals
  const pendingLibrary = useMemo(() => {
    if (!canLibraryApprove) return [];
    return (db.libraryItems || []).filter((item) => {
      if (item.isPublished || item.approvalStatus === 'REJECTED') return false;
      if (!canAccessDivision(user, item.division)) return false;
      if (division !== 'ALL' && item.division !== division) return false;
      return true;
    });
  }, [db.libraryItems, canLibraryApprove, user, division]);

  // 3. Leave approvals (HR / Admin / Founder)
  const pendingLeaves = useMemo(() => {
    if (!canLeaveApprove) return [];
    return (db.leaves || []).filter((l) => {
      if (l.status !== 'PENDING') return false;
      if (division !== 'ALL' && l.division !== division) return false;
      return true;
    });
  }, [db.leaves, canLeaveApprove, division]);

  // 4. Payroll approvals (Founder)
  const pendingPayrolls = useMemo(() => {
    if (!canPayrollApprove) return [];
    return (db.payrolls || []).filter((p) => {
      if (p.status !== 'FOUNDER_REVIEW') return false;
      if (division !== 'ALL' && p.division !== division) return false;
      return true;
    });
  }, [db.payrolls, canPayrollApprove, division]);

  // 5. Quotation approvals (Founder / Admin)
  const pendingQuotes = useMemo(() => {
    if (!canQuoteApprove) return [];
    if (division === 'APPS') return [];
    return (db.quotations || []).filter((q) => q.status === 'PENDING_FOUNDER');
  }, [db.quotations, canQuoteApprove, division]);

  // 6. App Production Release approvals (Founder)
  const pendingReleases = useMemo(() => {
    if (!canReleaseApprove) return [];
    if (division === 'WEB') return [];
    return (db.apps || []).filter((a) => !a.founderReleaseApproved && a.releaseStage !== 'LIVE');
  }, [db.apps, canReleaseApprove, division]);

  // Approval history log
  const approvalHistory = useMemo(() => {
    const entries = [];
    (db.tasks || [])
      .filter((t) => t.status === 'DONE' && t.reviewedAt)
      .forEach((t) =>
        entries.push({
          id: `hist_t_${t.id}`,
          kind: 'TASK',
          title: t.title,
          status: t.reviewStatus || 'APPROVED',
          note: t.reviewComment,
          date: t.reviewedAt,
          link: `/tasks/${t.id}`,
        })
      );
    (db.libraryItems || [])
      .filter((l) => l.approvalStatus === 'APPROVED' || l.approvalStatus === 'REJECTED')
      .forEach((l) =>
        entries.push({
          id: `hist_l_${l.id}`,
          kind: 'LIBRARY',
          title: l.title,
          status: l.approvalStatus,
          note: l.reviewComment,
          date: l.createdAt,
          link: l.division === 'APPS' ? '/apps/starters' : `/web/library/${l.id}`,
        })
      );
    (db.leaves || [])
      .filter((l) => l.status === 'APPROVED' || l.status === 'REJECTED')
      .forEach((l) =>
        entries.push({
          id: `hist_lv_${l.id}`,
          kind: 'LEAVE',
          title: `${l.employeeName} — ${l.leaveType}`,
          status: l.status,
          note: l.reviewerComment,
          date: l.fromDate,
          link: '/leaves',
        })
      );
    (db.quotations || [])
      .filter((q) => q.status === 'APPROVED' || q.status === 'REJECTED')
      .forEach((q) =>
        entries.push({
          id: `hist_q_${q.id}`,
          kind: 'QUOTATION',
          title: `${q.id} — ${q.projectTitle}`,
          status: q.status,
          note: formatINR(q.totalINR),
          date: q.approvedAt || q.createdAt,
          link: '/web/quotations',
        })
      );
    return entries.slice(0, 20);
  }, [db.tasks, db.libraryItems, db.leaves, db.quotations]);

  const totalPending =
    pendingTasks.length +
    pendingLibrary.length +
    pendingLeaves.length +
    pendingPayrolls.length +
    pendingQuotes.length +
    pendingReleases.length;

  const setItemNote = (key, val) => setNotesMap((prev) => ({ ...prev, [key]: val }));
  const getItemNote = (key) => notesMap[key] || '';

  if (!canAccess) {
    return (
      <LiquidGlassCard className="max-w-lg mx-auto my-12 p-8 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full flex items-center justify-center bg-amber-500/15 border border-amber-400/35 text-amber-400">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold">No Approval Authority Assigned</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          The Approvals Hub is available to Founder, Admin, HR, and Project Team Leaders.
        </p>
        <WaterPillButton onClick={() => navigate('/dashboard')}>Return to Dashboard</WaterPillButton>
      </LiquidGlassCard>
    );
  }

  const showSection = (sectionKey) => tab === 'ALL' || tab === sectionKey;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unified Approvals Hub"
        subtitle="Role-scoped action center for Founder, Admin, HR & Team Leaders across tasks, library, leaves, payroll, quotes, and releases"
        badge={`${totalPending} PENDING APPROVALS`}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          loading={isFetching}
          label="Total Pending"
          value={totalPending}
          sub="Across authorized queues"
          icon={ClipboardCheck}
        />
        <StatCard
          loading={isFetching}
          label="Task Reviews"
          value={pendingTasks.length}
          sub="Awaiting completion sign-off"
          icon={CheckCircle2}
          onClick={() => setTab('TASKS')}
        />
        <StatCard
          loading={isFetching}
          label="HR & Finance"
          value={pendingLeaves.length + pendingPayrolls.length + pendingQuotes.length}
          sub={`${pendingLeaves.length} leaves • ${pendingPayrolls.length} payroll`}
          icon={FileSpreadsheet}
          onClick={() => setTab(canPayrollApprove ? 'PAYROLL' : 'LEAVES')}
        />
        <StatCard
          loading={isFetching}
          label="Library & Releases"
          value={pendingLibrary.length + pendingReleases.length}
          sub={`${pendingLibrary.length} library • ${pendingReleases.length} app`}
          icon={Rocket}
          onClick={() => setTab('LIBRARY')}
        />
      </div>

      <Tabs
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'ALL', label: 'All Pending', count: totalPending, icon: ClipboardCheck },
          { id: 'TASKS', label: 'Task Reviews', count: pendingTasks.length, icon: CheckCircle2 },
          ...(canLibraryApprove ? [{ id: 'LIBRARY', label: 'Library', count: pendingLibrary.length, icon: Blocks }] : []),
          ...(canLeaveApprove ? [{ id: 'LEAVES', label: 'Leaves', count: pendingLeaves.length, icon: CalendarCheck }] : []),
          ...(canPayrollApprove ? [{ id: 'PAYROLL', label: 'Payroll', count: pendingPayrolls.length, icon: FileSpreadsheet }] : []),
          ...(canQuoteApprove ? [{ id: 'QUOTATIONS', label: 'Quotations', count: pendingQuotes.length, icon: CreditCard }] : []),
          ...(canReleaseApprove ? [{ id: 'RELEASES', label: 'Releases', count: pendingReleases.length, icon: Rocket }] : []),
          { id: 'HISTORY', label: 'History', count: approvalHistory.length, icon: History },
        ]}
      />

      {tab === 'HISTORY' ? (
        <LiquidGlassCard className="space-y-3" loading={isFetching} skeletonLines={6}>
          <h3 className="text-base font-bold">Recent Approval Decisions</h3>
          {approvalHistory.length === 0 ? (
            <EmptyState icon={History} title="No Approval History Yet" description="Approved and rejected decisions will appear here." />
          ) : (
            <div className="space-y-2.5">
              {approvalHistory.map((h) => (
                <div
                  key={h.id}
                  onClick={() => navigate(h.link)}
                  className="p-3.5 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] hover:border-[var(--accent-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer transition"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <Badge tone="indigo">{h.kind}</Badge>
                      <Badge tone={h.status === 'REJECTED' ? 'red' : 'emerald'}>{h.status}</Badge>
                    </div>
                    <p className="text-sm font-semibold truncate">{h.title}</p>
                    {h.note && <p className="text-xs text-[var(--text-secondary)] truncate">{h.note}</p>}
                  </div>
                  <span className="text-xs text-[var(--text-secondary)] shrink-0">{formatDate(h.date)}</span>
                </div>
              ))}
            </div>
          )}
        </LiquidGlassCard>
      ) : totalPending === 0 && tab === 'ALL' ? (
        <EmptyState
          icon={ShieldCheck}
          title="All Approval Queues Clear"
          description="There are zero pending approvals in your authorized role or team queues."
        />
      ) : (
        <div className="space-y-5">
          {/* TASK COMPLETION REVIEWS */}
          {showSection('TASKS') && (pendingTasks.length > 0 || tab === 'TASKS') && (
            <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)]" /> Task Completion Reviews ({pendingTasks.length})
                </h3>
                <Badge tone="cyan">TEAM LEAD / ADMIN / FOUNDER</Badge>
              </div>
              {pendingTasks.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No tasks awaiting completion review.</p>
              ) : (
                <div className="space-y-3">
                  {pendingTasks.map((t) => {
                    const ws = (db.workspaces || []).find((w) => w.id === t.workspaceId);
                    const assignee = (db.users || []).find((u) => u.id === t.assignedTo);
                    const noteKey = `task_${t.id}`;
                    return (
                      <div
                        key={t.id}
                        className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] space-y-3"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            {assignee && <UserAvatar user={assignee} size="md" />}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                                <Badge tone="amber">PENDING REVIEW</Badge>
                                <Badge tone="cyan">{ws?.division || 'WEB'}</Badge>
                                <span className="text-xs text-[var(--text-secondary)]">{ws?.name}</span>
                              </div>
                              <h4 className="text-sm font-bold text-[var(--text-primary)]">{t.title}</h4>
                              <p className="text-xs text-[var(--text-secondary)]">
                                Assignee: {assignee?.name || 'Assigned'} • Priority: {t.priority} • Due {formatDate(t.dueDate)}
                              </p>
                              {t.reviewComment && (
                                <p className="text-xs text-amber-300 mt-1">Submission Note: {t.reviewComment}</p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/tasks/${t.id}`)}
                            className="inline-flex items-center gap-1 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer shrink-0"
                          >
                            Inspect Task <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[var(--border-primary)]">
                          <div className="flex-1">
                            <GlassInput
                              value={getItemNote(noteKey)}
                              onChange={(e) => setItemNote(noteKey, e.target.value)}
                              placeholder="Optional approval note or revision reason..."
                            />
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <WaterPillButton
                              size="sm"
                              variant="emerald"
                              onClick={async () => {
                                try {
                                  await runAction(service.reviewTask, user, t.id, 'APPROVED', getItemNote(noteKey));
                                  toast.success('Task Approved', `"${t.title}" marked DONE.`);
                                } catch (err) {
                                  toast.error('Review Blocked', err.message);
                                }
                              }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Done
                            </WaterPillButton>
                            <WaterPillButton
                              size="sm"
                              variant="danger"
                              onClick={async () => {
                                try {
                                  await runAction(
                                    service.reviewTask,
                                    user,
                                    t.id,
                                    'REVISION',
                                    getItemNote(noteKey) || 'Revision requested from Approvals Hub'
                                  );
                                  toast.info('Returned for Revision', `"${t.title}" sent back to In Progress.`);
                                } catch (err) {
                                  toast.error('Review Blocked', err.message);
                                }
                              }}
                            >
                              <RotateCcw className="w-3.5 h-3.5" /> Request Revision
                            </WaterPillButton>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </LiquidGlassCard>
          )}

          {/* LIBRARY APPROVALS */}
          {showSection('LIBRARY') && canLibraryApprove && (pendingLibrary.length > 0 || tab === 'LIBRARY') && (
            <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Blocks className="w-4 h-4 text-[var(--accent-primary)]" /> Library Submissions ({pendingLibrary.length})
                </h3>
                <Badge tone="indigo">FOUNDER / ADMIN</Badge>
              </div>
              {pendingLibrary.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No library modules awaiting publication approval.</p>
              ) : (
                <div className="space-y-3">
                  {pendingLibrary.map((item) => {
                    const author = (db.users || []).find((u) => u.id === item.authorId);
                    const noteKey = `lib_${item.id}`;
                    return (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <Badge tone="cyan">{item.division}</Badge>
                              <Badge tone="amber">{item.category}</Badge>
                              <span className="font-mono text-xs text-[var(--text-secondary)]">{item.version}</span>
                            </div>
                            <h4 className="text-sm font-bold">{item.title}</h4>
                            <p className="text-xs text-[var(--text-secondary)]">
                              Submitted by {author?.name || 'Staff'} • {item.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`)}
                            className="inline-flex items-center gap-1 text-xs text-[var(--accent-primary)] hover:underline cursor-pointer shrink-0"
                          >
                            Review Code <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[var(--border-primary)]">
                          <div className="flex-1">
                            <GlassInput
                              value={getItemNote(noteKey)}
                              onChange={(e) => setItemNote(noteKey, e.target.value)}
                              placeholder="Review note / reason..."
                            />
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <WaterPillButton
                              size="sm"
                              variant="emerald"
                              onClick={async () => {
                                await runAction(service.reviewLibraryItem, user, item.id, 'APPROVED', getItemNote(noteKey));
                                toast.success('Library Approved', `"${item.title}" is now published.`);
                              }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Publish
                            </WaterPillButton>
                            <WaterPillButton
                              size="sm"
                              variant="danger"
                              onClick={async () => {
                                await runAction(service.reviewLibraryItem, user, item.id, 'REJECTED', getItemNote(noteKey));
                                toast.info('Library Rejected', `"${item.title}" returned to author.`);
                              }}
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </WaterPillButton>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </LiquidGlassCard>
          )}

          {/* LEAVE APPROVALS */}
          {showSection('LEAVES') && canLeaveApprove && (pendingLeaves.length > 0 || tab === 'LEAVES') && (
            <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-[var(--accent-primary)]" /> Leave Approvals ({pendingLeaves.length})
                </h3>
                <Badge tone="emerald">HR / ADMIN / FOUNDER</Badge>
              </div>
              {pendingLeaves.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No pending leave requests.</p>
              ) : (
                <div className="space-y-3">
                  {pendingLeaves.map((lv) => {
                    const emp = (db.users || []).find((u) => u.id === lv.userId);
                    const noteKey = `lv_${lv.id}`;
                    return (
                      <div
                        key={lv.id}
                        className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-3">
                            {emp && <UserAvatar user={emp} size="md" />}
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm">{lv.employeeName}</span>
                                <Badge tone="indigo">{lv.leaveType}</Badge>
                                <Badge tone="cyan">{lv.division}</Badge>
                              </div>
                              <p className="text-xs text-[var(--text-secondary)]">
                                {formatDate(lv.fromDate)} → {formatDate(lv.toDate)} • {lv.reason}
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[var(--border-primary)]">
                          <div className="flex-1">
                            <GlassInput
                              value={getItemNote(noteKey)}
                              onChange={(e) => setItemNote(noteKey, e.target.value)}
                              placeholder="HR / Admin leave comment..."
                            />
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <WaterPillButton
                              size="sm"
                              variant="emerald"
                              onClick={async () => {
                                await runAction(service.reviewLeave, user, lv.id, 'APPROVED', getItemNote(noteKey) || 'Approved');
                                toast.success('Leave Approved', `${lv.employeeName}'s leave approved.`);
                              }}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                            </WaterPillButton>
                            <WaterPillButton
                              size="sm"
                              variant="danger"
                              onClick={async () => {
                                await runAction(service.reviewLeave, user, lv.id, 'REJECTED', getItemNote(noteKey) || 'Rejected');
                                toast.info('Leave Rejected', `${lv.employeeName}'s leave rejected.`);
                              }}
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </WaterPillButton>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </LiquidGlassCard>
          )}

          {/* PAYROLL APPROVALS (FOUNDER) */}
          {showSection('PAYROLL') && canPayrollApprove && (pendingPayrolls.length > 0 || tab === 'PAYROLL') && (
            <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[var(--accent-primary)]" /> Payroll Authorizations ({pendingPayrolls.length})
                </h3>
                <Badge tone="amber">FOUNDER ONLY</Badge>
              </div>
              {pendingPayrolls.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No payroll runs awaiting Founder approval.</p>
              ) : (
                <div className="space-y-3">
                  {pendingPayrolls.map((p) => (
                    <div
                      key={p.id}
                      className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-bold text-sm">{p.employeeName}</span>
                          <Badge tone="cyan">{p.division}</Badge>
                          <Badge tone="amber">{p.status}</Badge>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {p.month} {p.year} • Net Payable: <strong className="text-emerald-400">{formatINR(p.netPayable)}</strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <WaterPillButton
                          size="sm"
                          variant="emerald"
                          onClick={async () => {
                            await runAction(service.transitionPayrollStatus, user, p.id, 'READY_FOR_PAYOUT', 'Approved via Approvals Hub');
                            toast.success('Payroll Approved', `${p.employeeName} ready for Payout team.`);
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve for Payout
                        </WaterPillButton>
                        <WaterPillButton
                          size="sm"
                          variant="danger"
                          onClick={async () => {
                            await runAction(service.transitionPayrollStatus, user, p.id, 'ON_HOLD', 'Put on hold via Approvals Hub');
                            toast.warning('Payroll Held', `${p.employeeName} set to ON_HOLD.`);
                          }}
                        >
                          Put On Hold
                        </WaterPillButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassCard>
          )}

          {/* QUOTATION APPROVALS */}
          {showSection('QUOTATIONS') && canQuoteApprove && (pendingQuotes.length > 0 || tab === 'QUOTATIONS') && (
            <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-[var(--accent-primary)]" /> Quotation Approvals ({pendingQuotes.length})
                </h3>
                <Badge tone="cyan">FOUNDER / ADMIN</Badge>
              </div>
              {pendingQuotes.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">No quotations awaiting approval.</p>
              ) : (
                <div className="space-y-3">
                  {pendingQuotes.map((q) => (
                    <div
                      key={q.id}
                      className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-mono text-xs text-[var(--accent-primary)]">{q.id}</span>
                          <Badge tone="amber">{q.status}</Badge>
                        </div>
                        <p className="font-bold text-sm">{q.projectTitle}</p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Client: {q.clientName} • Total: <strong className="text-emerald-400">{formatINR(q.totalINR)}</strong>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <WaterPillButton
                          size="sm"
                          variant="emerald"
                          onClick={async () => {
                            await runAction(service.approveQuotation, user, q.id, 'APPROVED');
                            toast.success('Quotation Approved', `${q.id} approved.`);
                          }}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </WaterPillButton>
                        <WaterPillButton
                          size="sm"
                          variant="danger"
                          onClick={async () => {
                            await runAction(service.approveQuotation, user, q.id, 'REJECTED');
                            toast.info('Quotation Rejected', `${q.id} marked REJECTED.`);
                          }}
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </WaterPillButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassCard>
          )}

          {/* APP RELEASE APPROVALS */}
          {showSection('RELEASES') && canReleaseApprove && (pendingReleases.length > 0 || tab === 'RELEASES') && (
            <LiquidGlassCard className="space-y-4" loading={isFetching} skeletonLines={4}>
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold flex items-center gap-2">
                  <Rocket className="w-4 h-4 text-[var(--accent-primary)]" /> App Production Release Authorizations ({pendingReleases.length})
                </h3>
                <Badge tone="indigo">FOUNDER ONLY</Badge>
              </div>
              {pendingReleases.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">All eligible releases are already authorized.</p>
              ) : (
                <div className="space-y-3">
                  {pendingReleases.map((app) => (
                    <div
                      key={app.id}
                      className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="font-bold text-sm">{app.name} (v{app.version})</span>
                          <Badge tone="cyan">{app.releaseStage}</Badge>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {app.packageName} • {app.playConsoleStatus}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <WaterPillButton
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate('/apps/pipeline')}
                        >
                          View Pipeline
                        </WaterPillButton>
                        <WaterPillButton
                          size="sm"
                          variant="emerald"
                          onClick={async () => {
                            await runAction(service.approveAppProductionRelease, user, app.id);
                            toast.success('Production Release Authorized', `${app.name} authorized for Play Store release.`);
                          }}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" /> Authorize Release
                        </WaterPillButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </LiquidGlassCard>
          )}
        </div>
      )}
    </div>
  );
}
