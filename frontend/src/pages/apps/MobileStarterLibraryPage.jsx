import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Download,
  FileArchive,
  FolderOpen,
  Plus,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { downloadLibrarySource } from '../../utils/codeDownload';
import { hasPermission, PERMISSIONS, ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LibrarySubmissionModal from '../../components/shared/LibrarySubmissionModal';
import LibraryFolderExplorer from '../../components/shared/LibraryFolderExplorer';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import SearchInput from '../../components/ui/SearchInput';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';

const MOBILE_CATEGORIES = [
  { value: 'MOBILE_FLUTTER', label: 'Flutter (Dart)' },
  { value: 'MOBILE_RN', label: 'React Native' },
  { value: 'MOBILE_KOTLIN', label: 'Kotlin / Android' },
];

export default function MobileStarterLibraryPage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const [cat, setCat] = useState('ALL');
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [explorerItem, setExplorerItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const isFetching = useFetchLoading([cat], 240, false);

  const canSubmit =
    hasPermission(user, PERMISSIONS.LIBRARY_MANAGE) ||
    hasPermission(user, PERMISSIONS.LIBRARY_SUBMIT);
  const canPublish = hasPermission(user, PERMISSIONS.LIBRARY_PUBLISH);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.libraryItems.filter((i) => {
      if (i.division !== 'APPS') return false;
      if (user.role === ROLES.STAFF && !i.isPublished && i.authorId !== user.id) return false;
      if (cat !== 'ALL' && i.category !== cat) return false;
      if (q && !i.title.toLowerCase().includes(q) && !i.techStack.join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [db.libraryItems, user.role, user.id, cat, query]);

  const handleCreateSubmit = async (payload) => {
    try {
      const created = await runAction(service.createLibraryItem, user, payload);
      toast.success(
        created.isPublished ? 'Mobile Starter Published' : 'Submitted for Approval',
        created.isPublished ? created.title : `"${created.title}" sent to Founder for approval.`
      );
      setModalOpen(false);
    } catch (err) {
      toast.error('Submission Failed', err.message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mobile App Starter Library"
        subtitle="Folder-structured Flutter, React Native, and Kotlin/Android modules & ZIP packages"
        badge={`${items.length} STARTERS`}
        actions={
          canSubmit && (
            <WaterPillButton onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" /> {user.role === ROLES.FOUNDER ? 'Add Starter / ZIP' : 'Submit Starter / ZIP'}
            </WaterPillButton>
          )
        }
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs
          activeTab={cat}
          onChange={setCat}
          tabs={[
            { id: 'ALL', label: 'All Mobile Kits', icon: Smartphone },
            { id: 'MOBILE_FLUTTER', label: 'Flutter', icon: Code2 },
            { id: 'MOBILE_RN', label: 'React Native', icon: Code2 },
            { id: 'MOBILE_KOTLIN', label: 'Kotlin / Android', icon: Code2 },
          ]}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="Search AdMob, Play Billing, Auth..." className="w-72" />
      </div>

      {isFetching ? (
        <CardGridSkeleton count={4} colsClass="grid lg:grid-cols-2 gap-5" />
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
        {items.map((item) => {
          const author = db.users.find((u) => u.id === item.authorId);
          const isZipPkg = item.packageMode === 'ZIP_PACKAGE';
          const fileCount = isZipPkg ? item.zipPackage?.manifest?.length || 1 : item.files?.length || 1;
          return (
            <LiquidGlassCard key={item.id} className="space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge tone="cyan">{item.category}</Badge>
                    <Badge tone={item.isPublished ? 'emerald' : item.approvalStatus === 'REJECTED' ? 'red' : 'amber'}>
                      {item.isPublished ? 'PUBLISHED' : item.approvalStatus || 'PENDING_APPROVAL'}
                    </Badge>
                  </div>
                  <span className="font-mono text-xs text-[var(--accent-primary)]">{item.version}</span>
                </div>
                <div>
                  <h3 className="text-base font-bold">{item.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{item.description}</p>
                  <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)] mt-1.5">
                    <span className="inline-flex items-center gap-1 text-[var(--accent-primary)]">
                      {isZipPkg ? <FileArchive className="w-3.5 h-3.5" /> : <FolderOpen className="w-3.5 h-3.5" />}
                      {isZipPkg ? 'ZIP Package' : `${fileCount} file${fileCount > 1 ? 's' : ''}`}
                    </span>
                    {author && <span>• {author.name}</span>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {item.dependencies.map((d) => (
                    <Badge key={d} tone="indigo">{d}</Badge>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-primary)] text-xs text-[var(--text-secondary)]">
                <WaterPillButton size="sm" variant="ghost" onClick={() => setExplorerItem(item)}>
                  <FolderOpen className="w-3.5 h-3.5" /> {isZipPkg ? 'Inspect Package' : 'Browse Folder & Code'}
                </WaterPillButton>
                <div className="flex flex-wrap items-center gap-1.5">
                  <WaterPillButton
                    size="sm"
                    onClick={async () => {
                      await downloadLibrarySource(item);
                      toast.success('Downloaded', item.title);
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> {isZipPkg ? 'Download' : 'Download ZIP'}
                  </WaterPillButton>
                  {canPublish && !item.isPublished && (
                    <>
                      <WaterPillButton
                        size="sm"
                        variant="emerald"
                        onClick={async () => {
                          try {
                            await runAction(service.reviewLibraryItem, user, item.id, 'APPROVED');
                            toast.success('Approved & Published', item.title);
                          } catch (err) {
                            toast.error('Action Failed', err.message);
                          }
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </WaterPillButton>
                      <WaterPillButton
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          try {
                            await runAction(service.reviewLibraryItem, user, item.id, 'REJECTED', 'Needs revision');
                            toast.info('Rejected', item.title);
                          } catch (err) {
                            toast.error('Action Failed', err.message);
                          }
                        }}
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </WaterPillButton>
                    </>
                  )}
                  {(user?.role === ROLES.FOUNDER || user?.role === ROLES.ADMIN || hasPermission(user, PERMISSIONS.LIBRARY_MANAGE) || item.authorId === user?.id) && (
                    <WaterPillButton
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget(item)}
                      title="Delete Starter"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </WaterPillButton>
                  )}
                </div>
              </div>
            </LiquidGlassCard>
          );
        })}
        </div>
      )}

      <LibrarySubmissionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        user={user}
        division="APPS"
        categories={MOBILE_CATEGORIES}
        defaultCategory="MOBILE_FLUTTER"
        onSubmitModule={handleCreateSubmit}
      />

      <GlassModal
        open={Boolean(explorerItem)}
        onClose={() => setExplorerItem(null)}
        title={explorerItem?.title}
        subtitle={explorerItem?.description}
        maxWidth="max-w-4xl"
      >
        {explorerItem && <LibraryFolderExplorer item={explorerItem} />}
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Starter Package"
        message={`Delete "${deleteTarget?.title || ''}" from the Mobile Starter Library?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteLibraryItem, user, deleteTarget.id);
            toast.success('Starter Deleted', deleteTarget.title);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
