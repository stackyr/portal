import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Smartphone, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatINR } from '../../utils/calculations';
import { hasPermission, PERMISSIONS } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import GlassModal from '../../components/modals/GlassModal';
import { GlassInput, GlassSelect, GlassTextarea } from '../../components/forms/FormControls';
import Badge from '../../components/ui/Badge';
import SearchInput from '../../components/ui/SearchInput';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function AppManagementStudioPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const canCreate = hasPermission(user, PERMISSIONS.APP_MANAGE);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const isFetching = useFetchLoading([], 250, false);
  const [creatingApp, wrapCreateApp] = useAsyncSubmit();

  const appWorkspaces = db.workspaces.filter((w) => w.division === 'APPS');
  const [form, setForm] = useState({
    name: '',
    packageName: 'io.stackyr.',
    description: '',
    platform: 'Flutter',
    version: '1.0.0',
    workspaceId: appWorkspaces[0]?.id || '',
  });

  const apps = db.apps.filter(
    (a) => !query.trim() || a.name.toLowerCase().includes(query.toLowerCase()) || a.packageName.toLowerCase().includes(query.toLowerCase())
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const app = await runAction(service.createApp, user, form);
      toast.success('App Registered', `${app.name} initialized with 14-day testing tracker.`);
      setCreateOpen(false);
      setForm({ ...form, name: '', packageName: 'io.stackyr.', description: '' });
    } catch (err) {
      toast.error('Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="App Management Studio"
        subtitle="Internal mobile app portfolio across Android, iOS, Flutter & React Native"
        badge={`${apps.length} APPS`}
        actions={
          canCreate && (
            <WaterPillButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> Register New App
            </WaterPillButton>
          )
        }
      />

      <SearchInput value={query} onChange={setQuery} placeholder="Search app name or package ID..." className="sm:w-80" />

      {isFetching ? (
        <CardGridSkeleton count={4} />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {apps.map((app) => (
          <LiquidGlassCard key={app.id} hover onClick={() => navigate(`/apps/studio/${app.id}`)} className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/35 text-[var(--accent-primary)]">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">{app.name}</h3>
                  <p className="text-xs font-mono text-[var(--text-secondary)]">{app.packageName}</p>
                </div>
              </div>
              <Badge tone="indigo">{app.platform}</Badge>
            </div>

            <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{app.description}</p>

            <div className="grid grid-cols-2 gap-2 text-xs p-3 rounded-2xl bg-[var(--surface-secondary)]">
              <div>
                <div className="text-[var(--text-secondary)]">Monthly Revenue</div>
                <div className="font-bold text-emerald-400">{formatINR(app.monthlyRevenueINR)}</div>
              </div>
              <div>
                <div className="text-[var(--text-secondary)]">Monthly Expenses</div>
                <div className="font-bold">{formatINR(app.monthlyExpensesINR)}</div>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-[var(--border-primary)]">
              <div className="flex items-center gap-2">
                <Badge>{app.releaseStage}</Badge>
                <span className="text-[var(--text-secondary)]">AdMob: {app.admobStatus}</span>
              </div>
              {canCreate && (
                <WaterPillButton
                  size="sm"
                  variant="danger"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteTarget(app);
                  }}
                  title="Delete App"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </WaterPillButton>
              )}
            </div>
          </LiquidGlassCard>
          ))}
        </div>
      )}

      <GlassModal open={createOpen} onClose={() => setCreateOpen(false)} title="Register Mobile Application">
        <form onSubmit={wrapCreateApp(handleCreate)} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <GlassInput label="App Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <GlassInput label="Package / Bundle ID" required value={form.packageName} onChange={(e) => setForm({ ...form, packageName: e.target.value })} />
            <GlassSelect label="Platform" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
              <option value="Android">Android (Kotlin)</option>
              <option value="Flutter">Flutter</option>
              <option value="React Native">React Native</option>
              <option value="iOS">iOS</option>
            </GlassSelect>
            <GlassInput label="Version" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
          </div>
          <GlassSelect label="Assigned App Squad" value={form.workspaceId} onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}>
            {appWorkspaces.map((w) => (
              <option key={w.id} value={w.id}>{w.name}</option>
            ))}
          </GlassSelect>
          <GlassTextarea label="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <WaterPillButton variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={creatingApp}>Create App</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete App Project"
        message={`Delete "${deleteTarget?.name || ''}" along with its testing logs, revenue history, and bonus pools?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteApp, user, deleteTarget.id);
            toast.success('App Deleted', deleteTarget.name);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
