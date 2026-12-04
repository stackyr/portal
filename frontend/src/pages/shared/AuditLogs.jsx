import React, { useMemo, useState } from 'react';
import { Activity, ShieldCheck } from 'lucide-react';
import { useData } from '../../contexts/DataContext';
import { formatDate } from '../../utils/calculations';
import PageHeader from '../../components/shared/PageHeader';
import DataTable from '../../components/tables/DataTable';
import Badge from '../../components/ui/Badge';
import { GlassSelect } from '../../components/forms/FormControls';
import { useFetchLoading } from '../../hooks/useFetchLoading';

export default function AuditLogs() {
  const { db } = useData();
  const [actionFilter, setActionFilter] = useState('ALL');
  const isFetching = useFetchLoading([actionFilter], 240, false);

  const actions = useMemo(() => {
    const set = new Set((db.auditLogs || []).map((a) => a.action));
    return ['ALL', ...Array.from(set)];
  }, [db.auditLogs]);

  const rows = useMemo(() => {
    return (db.auditLogs || []).filter((a) => actionFilter === 'ALL' || a.action === actionFilter);
  }, [db.auditLogs, actionFilter]);

  const columns = [
    { key: 'timestamp', label: 'Timestamp', sortable: true, render: (r) => formatDate(r.timestamp, true) },
    { key: 'actorName', label: 'Actor', sortable: true },
    { key: 'action', label: 'Action', sortable: true, render: (r) => <Badge tone="cyan">{r.action}</Badge> },
    { key: 'resourceType', label: 'Resource', render: (r) => `${r.resourceType} (${r.resourceId})` },
    { key: 'metadata', label: 'Details (Secrets Masked)' },
    { key: 'ipAddress', label: 'IP', render: (r) => <span className="font-mono text-xs">{r.ipAddress}</span> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Immutable Security Audit Logs"
        subtitle="Append-only record of logins, approvals, payouts, and vault decryptions"
        badge="APPEND-ONLY"
        actions={
          <div className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
            <ShieldCheck className="w-4 h-4" /> Zero Plaintext Secrets Logged
          </div>
        }
      />

      <DataTable
        loading={isFetching}
        columns={columns}
        data={rows}
        searchableKeys={['actorName', 'action', 'resourceType', 'metadata']}
        searchPlaceholder="Search actor, action, resource..."
        actionsSlot={
          <GlassSelect value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} className="w-52">
            {actions.map((a) => (
              <option key={a} value={a}>
                {a === 'ALL' ? 'All Event Types' : a}
              </option>
            ))}
          </GlassSelect>
        }
      />
    </div>
  );
}
