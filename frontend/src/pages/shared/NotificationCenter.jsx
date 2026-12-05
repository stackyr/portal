import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ClipboardCheck, Loader2, Mail, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useDivision } from '../../contexts/DivisionContext';
import { formatDate } from '../../utils/calculations';
import { canAccessApprovalsHub, hasPermission, isNotificationForUser, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Badge from '../../components/ui/Badge';
import Tabs from '../../components/ui/Tabs';
import EmptyState from '../../components/ui/EmptyState';
import LoadingSkeleton from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function NotificationCenter() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { division } = useDivision();
  const [filter, setFilter] = useState('ALL');
  const [deletingId, setDeletingId] = useState(null);
  const isFetching = useFetchLoading([filter], 230);

  const canApprovals = canAccessApprovalsHub(user, db.workspaces);
  const canEmailHub = hasPermission(user, PERMISSIONS.EMAIL_HUB_SEND);

  const scopedNotifications = useMemo(() => {
    return (db.notifications || []).filter((n) => isNotificationForUser(n, user, division));
  }, [db.notifications, user, division]);

  const notifications = useMemo(() => {
    return scopedNotifications.filter((n) => {
      if (filter === 'UNREAD') return !n.isRead;
      if (filter === 'APPROVALS') {
        return n.category === 'APPROVAL' || /APPROV|REVIEW|REQUEST/i.test(n.type || '');
      }
      if (filter === 'UPDATES') {
        return n.category === 'COMPLETE' || n.category === 'STATUS' || n.category === 'CREATE';
      }
      return true;
    });
  }, [scopedNotifications, filter]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Center"
        subtitle="Role-targeted approval alerts, status changes, creations & completion notifications"
        badge={`${scopedNotifications.filter((n) => !n.isRead).length} UNREAD`}
        actions={
          <div className="flex flex-wrap gap-2">
            {canEmailHub && (
              <WaterPillButton variant="ghost" onClick={() => navigate('/email-hub')}>
                <Mail className="w-4 h-4" /> Email Notification Hub
              </WaterPillButton>
            )}
            {canApprovals && (
              <WaterPillButton onClick={() => navigate('/approvals')}>
                <ClipboardCheck className="w-4 h-4" /> Approvals Hub
              </WaterPillButton>
            )}
            <WaterPillButton variant="ghost" onClick={async () => await runAction(service.markAllNotificationsReadForUser, user, division)}>
              <CheckCheck className="w-4 h-4" /> Mark All Read
            </WaterPillButton>
          </div>
        }
      />

      <Tabs
        activeTab={filter}
        onChange={setFilter}
        tabs={[
          { id: 'ALL', label: 'All Notifications', count: scopedNotifications.length },
          { id: 'UNREAD', label: 'Unread', count: scopedNotifications.filter((n) => !n.isRead).length },
          { id: 'APPROVALS', label: 'Approvals' },
          { id: 'UPDATES', label: 'Status & Completions' },
        ]}
      />

      {isFetching ? (
        <LoadingSkeleton rows={5} />
      ) : notifications.length === 0 ? (
        <EmptyState icon={Bell} title="Inbox Clear" description="No notifications match this filter." />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <LiquidGlassCard
              key={n.id}
              hover
              onClick={async () => {
                await runAction(service.markNotificationRead, n.id);
                if (n.link) navigate(n.link);
              }}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.isRead ? 'opacity-70' : '!border-[var(--accent-primary)]/45'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="cyan">{n.type}</Badge>
                  {n.category && <Badge tone={n.category === 'APPROVAL' ? 'amber' : n.category === 'COMPLETE' ? 'emerald' : 'indigo'}>{n.category}</Badge>}
                  <Badge tone="indigo">{n.division}</Badge>
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)]" />}
                </div>
                <h4 className="text-sm font-bold text-[var(--text-primary)]">{n.title}</h4>
                <p className="text-xs text-[var(--text-secondary)]">{n.message}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-xs text-[var(--text-secondary)]">{formatDate(n.createdAt, true)}</span>
                <button
                  type="button"
                  title="Dismiss notification"
                  disabled={deletingId === n.id}
                  onClick={async (e) => {
                    e.stopPropagation();
                    setDeletingId(n.id);
                    try {
                      await runAction(service.deleteNotification, n.id);
                    } finally {
                      setDeletingId(null);
                    }
                  }}
                  className="p-1.5 rounded-full hover:bg-red-500/15 text-[var(--text-secondary)] hover:text-red-400 disabled:opacity-60 transition cursor-pointer"
                >
                  {deletingId === n.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </LiquidGlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
