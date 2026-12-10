import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Blocks,
  CheckCircle2,
  Code2,
  Download,
  FileArchive,
  FolderGit2,
  FolderOpen,
  Heart,
  Plus,
  Server,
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
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import SearchInput from '../../components/ui/SearchInput';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import { GlassSelect } from '../../components/forms/FormControls';
import EmptyState from '../../components/ui/EmptyState';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';

const WEB_CATEGORIES = [
  { value: 'FRONTEND_UI', label: 'FRONTEND_UI' },
  { value: 'BACKEND_API', label: 'BACKEND_API' },
  { value: 'FULL_PROJECT', label: 'FULL_PROJECT' },
];

export default function ModularLibrary({ defaultCategory = 'ALL' }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const [category, setCategory] = useState(defaultCategory);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState('latest');
  const isFetching = useFetchLoading([category, sortBy], 240, false);
  const [favorites, setFavorites] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('stackyr_lib_favs') || '[]');
    } catch {
      return [];
    }
  });
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const canSubmit =
    hasPermission(user, PERMISSIONS.LIBRARY_MANAGE) ||
    hasPermission(user, PERMISSIONS.LIBRARY_SUBMIT);
  const canPublish = hasPermission(user, PERMISSIONS.LIBRARY_PUBLISH);
  const canManageLib = hasPermission(user, PERMISSIONS.LIBRARY_MANAGE);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = (db.libraryItems || []).filter((item) => {
      if (item.division !== 'WEB') return false;
      if (user.role === ROLES.STAFF && !item.isPublished && item.authorId !== user.id) {
        return false;
      }
      if (category !== 'ALL' && item.category !== category) return false;
      if (q) {
        const hit =
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.techStack.join(' ').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    if (sortBy === 'pending') {
      list = list.filter((i) => !i.isPublished);
    } else if (sortBy === 'popular') {
      list = [...list].sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0));
    } else if (sortBy === 'favorites') {
      list = list.filter((i) => favorites.includes(i.id));
    } else {
      list = [...list].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    }
    return list;
  }, [db.libraryItems, user.role, user.id, category, query, sortBy, favorites]);

  const toggleFav = (id) => {
    const next = favorites.includes(id) ? favorites.filter((f) => f !== id) : [...favorites, id];
    setFavorites(next);
    localStorage.setItem('stackyr_lib_favs', JSON.stringify(next));
  };

  const handleDownload = async (e, item) => {
    e.stopPropagation();
    await downloadLibrarySource(item);
    toast.success('Package Downloaded', `Downloaded ${item.title}`);
  };

  const handleCreateSubmit = async (payload) => {
    try {
      const created = await runAction(service.createLibraryItem, user, payload);
      toast.success(
        created.isPublished ? 'Published to Library' : 'Submitted for Approval',
        created.isPublished
          ? `"${created.title}" is now live.`
          : `"${created.title}" sent to Founder for approval.`
      );
      setCreateOpen(false);
    } catch (err) {
      toast.error('Submission Failed', err.message);
    }
  };

  const statusLabel = (item) => {
    if (item.isPublished) return { text: 'PUBLISHED', tone: 'emerald' };
    if (item.approvalStatus === 'REJECTED') return { text: 'REJECTED', tone: 'red' };
    if (item.approvalStatus === 'PENDING_APPROVAL') return { text: 'PENDING APPROVAL', tone: 'amber' };
    return { text: 'DRAFT', tone: 'indigo' };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="STACKYR Web Modular Library"
        subtitle="Folder-structured code modules, multi-file kits, and downloadable ZIP packages"
        badge={`${items.length} MODULES`}
        actions={
          canSubmit && (
            <WaterPillButton onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" /> {user.role === ROLES.FOUNDER ? 'Add Files / Package' : 'Submit Files / Package'}
            </WaterPillButton>
          )
        }
      />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <Tabs
          activeTab={category}
          onChange={setCategory}
          tabs={[
            { id: 'ALL', label: 'All Web Modules', icon: Blocks },
            { id: 'FRONTEND_UI', label: 'Frontend UI', icon: Code2 },
            { id: 'BACKEND_API', label: 'Backend APIs', icon: Server },
            { id: 'FULL_PROJECT', label: 'Full Starters', icon: FolderGit2 },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Search modules or stack..." className="w-64" />
          <GlassSelect value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="w-40">
            <option value="latest">Latest</option>
            <option value="popular">Most Used</option>
            <option value="favorites">Favorites</option>
            <option value="pending">Pending / Drafts</option>
          </GlassSelect>
        </div>
      </div>

      {isFetching ? (
        <CardGridSkeleton count={6} />
      ) : items.length === 0 ? (
        <EmptyState title="No modules match" description="Try another category or search term." />
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {items.map((item) => {
            const isFav = favorites.includes(item.id);
            const badge = statusLabel(item);
            const author = db.users.find((u) => u.id === item.authorId);
            const isZipPkg = item.packageMode === 'ZIP_PACKAGE';
            const fileCount = isZipPkg ? item.zipPackage?.manifest?.length || 1 : item.files?.length || 1;

            return (
              <LiquidGlassCard
                key={item.id}
                hover
                onClick={() => navigate(`/web/library/${item.id}`)}
                className="flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <Badge tone="indigo">{item.category}</Badge>
                    <Badge tone={badge.tone}>{badge.text}</Badge>
                  </div>
                  <h3 className="text-base font-bold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">{item.description}</p>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {item.techStack.map((tag) => (
                      <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 border border-[var(--border-primary)]">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-[var(--text-secondary)] mt-3">
                    <span className="inline-flex items-center gap-1 text-[var(--accent-primary)]">
                      {isZipPkg ? <FileArchive className="w-3.5 h-3.5" /> : <FolderOpen className="w-3.5 h-3.5" />}
                      {isZipPkg ? 'ZIP Package' : `${fileCount} file${fileCount > 1 ? 's' : ''}`}
                    </span>
                    {author && <span>• {author.name}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-primary)]" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-mono text-[var(--accent-primary)]">{item.version}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => toggleFav(item.id)}
                      className={`p-1.5 rounded-full hover:bg-white/10 cursor-pointer ${isFav ? 'text-rose-400' : 'text-[var(--text-secondary)]'}`}
                      title="Favorite"
                    >
                      <Heart className="w-3.5 h-3.5" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                    <WaterPillButton size="sm" variant="ghost" onClick={(e) => handleDownload(e, item)}>
                      <Download className="w-3 h-3" /> {isZipPkg ? 'Download' : 'ZIP'}
                    </WaterPillButton>
                    {canPublish && !item.isPublished && (
                      <>
                        <WaterPillButton
                          size="sm"
                          variant="emerald"
                          onClick={async () => {
                            await runAction(service.reviewLibraryItem, user, item.id, 'APPROVED');
                            toast.success('Approved & Published', item.title);
                          }}
                        >
                          <CheckCircle2 className="w-3 h-3" /> Approve
                        </WaterPillButton>
                        {item.approvalStatus === 'PENDING_APPROVAL' && (
                          <WaterPillButton
                            size="sm"
                            variant="danger"
                            onClick={async () => {
                              await runAction(service.reviewLibraryItem, user, item.id, 'REJECTED', 'Needs revision');
                              toast.info('Submission Rejected', item.title);
                            }}
                          >
                            <XCircle className="w-3 h-3" />
                          </WaterPillButton>
                        )}
                      </>
                    )}
                    {canPublish && item.isPublished && (
                      <WaterPillButton
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          await runAction(service.togglePublishLibraryItem, user, item.id, false);
                          toast.info('Unpublished', item.title);
                        }}
                      >
                        Unpublish
                      </WaterPillButton>
                    )}
                    {(user?.role === ROLES.FOUNDER || user?.role === ROLES.ADMIN || canManageLib || item.authorId === user?.id) && (
                      <WaterPillButton
                        size="sm"
                        variant="danger"
                        onClick={() => setDeleteTarget(item)}
                        title="Delete Module"
                      >
                        <Trash2 className="w-3 h-3" />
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
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        user={user}
        division="WEB"
        categories={WEB_CATEGORIES}
        defaultCategory={defaultCategory === 'ALL' ? 'FRONTEND_UI' : defaultCategory}
        onSubmitModule={handleCreateSubmit}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Library Module"
        message={`Delete "${deleteTarget?.title || ''}" from the Modular Library?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteLibraryItem, user, deleteTarget.id);
            toast.success('Module Deleted', deleteTarget.title);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
