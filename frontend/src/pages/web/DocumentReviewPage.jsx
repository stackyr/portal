import React, { useMemo, useState } from 'react';
import { Download, ExternalLink, FileCheck2, MessageSquare, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useToast } from '../../contexts/ToastContext';
import { formatDate } from '../../utils/calculations';
import { ROLES } from '../../utils/permissions';
import PageHeader from '../../components/shared/PageHeader';
import LiquidGlassCard from '../../components/glass/LiquidGlassCard';
import WaterPillButton from '../../components/glass/WaterPillButton';
import SearchInput from '../../components/ui/SearchInput';
import Badge from '../../components/ui/Badge';
import GlassModal from '../../components/modals/GlassModal';
import ConfirmDialog from '../../components/modals/ConfirmDialog';
import { GlassInput, GlassSelect } from '../../components/forms/FormControls';
import { CardGridSkeleton } from '../../components/ui/LoadingSkeleton';
import { useFetchLoading } from '../../hooks/useFetchLoading';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function DocumentReviewPage() {
  const { user } = useAuth();
  const { db, runAction, service } = useData();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [commentMap, setCommentMap] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const isFetching = useFetchLoading([], 240, false);
  const [uploadingDoc, wrapUploadDoc] = useAsyncSubmit();

  const webWorkspaces = db.workspaces.filter((w) => w.division === 'WEB');
  const [form, setForm] = useState({
    workspaceId: webWorkspaces[0]?.id || '',
    title: '',
    documentType: 'SRS',
    figmaUrl: '',
    notes: '',
  });

  const docs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return db.documents.filter((d) => !q || d.title.toLowerCase().includes(q) || d.documentType.toLowerCase().includes(q));
  }, [db.documents, query]);

  const handleUpload = async (e) => {
    e.preventDefault();
    await runAction(service.createDocument, user, form);
    toast.success('Document Uploaded', `Created v1 of "${form.title}".`);
    setUploadOpen(false);
    setForm({ ...form, title: '', figmaUrl: '', notes: '' });
  };

  const handleDownloadSim = (doc) => {
    const latest = doc.versions[doc.versions.length - 1];
    const blob = new Blob(
      [`STACKYR Document Hub\nTitle: ${doc.title}\nType: ${doc.documentType}\nVersion: ${latest.version}\nStatus: ${doc.status}\nNotes: ${latest.notes}`],
      { type: 'text/plain;charset=utf-8' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = latest.fileName || `${doc.title}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Downloaded', latest.fileName);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Document Review Hub"
        subtitle="SRS specifications, NDAs, contracts, Figma links, and versioned client feedback"
        badge={`${docs.length} DOCUMENTS`}
        actions={
          <WaterPillButton onClick={() => setUploadOpen(true)}>
            <Plus className="w-4 h-4" /> Upload Document
          </WaterPillButton>
        }
      />

      <SearchInput value={query} onChange={setQuery} placeholder="Search SRS, NDA, Contract..." className="sm:w-80" />

      {isFetching ? (
        <CardGridSkeleton count={4} colsClass="grid lg:grid-cols-2 gap-5" />
      ) : (
        <div className="grid lg:grid-cols-2 gap-5">
          {docs.map((doc) => {
          const ws = db.workspaces.find((w) => w.id === doc.workspaceId);
          return (
            <LiquidGlassCard key={doc.id} className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge tone="indigo">{doc.documentType}</Badge>
                    <Badge>{doc.status}</Badge>
                  </div>
                  <h3 className="text-base font-bold">{doc.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">Project: {ws?.name || 'General'}</p>
                </div>
                <div className="flex gap-1.5">
                  <WaterPillButton size="sm" variant="ghost" onClick={() => handleDownloadSim(doc)}>
                    <Download className="w-3.5 h-3.5" />
                  </WaterPillButton>
                  <WaterPillButton
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await runAction(service.addDocumentVersion, user, doc.id, { notes: 'Updated revision uploaded' });
                      toast.success('New Version Added', `Uploaded v${doc.versions.length + 1}`);
                    }}
                  >
                    <Upload className="w-3.5 h-3.5" /> +v{doc.versions.length + 1}
                  </WaterPillButton>
                  {(user.role === ROLES.FOUNDER || user.role === ROLES.ADMIN || doc.uploadedBy === user?.id) && (
                    <WaterPillButton
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget(doc)}
                      title="Delete Document"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </WaterPillButton>
                  )}
                </div>
              </div>

              {doc.figmaUrl && (
                <a
                  href={doc.figmaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-primary)] hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Open Figma Spec
                </a>
              )}

              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">Version History</span>
                {doc.versions.map((v) => (
                  <div key={v.version} className="flex items-center justify-between text-xs p-2 rounded-xl bg-[var(--surface-secondary)]">
                    <span>
                      <strong className="text-[var(--accent-primary)]">{v.version}</strong> — {v.fileName}
                    </span>
                    <span className="text-[var(--text-secondary)]">{formatDate(v.uploadedAt)}</span>
                  </div>
                ))}
              </div>

              {/* Comments */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-primary)]">
                {(doc.comments || []).map((c) => {
                  const author = db.users.find((u) => u.id === c.authorId);
                  return (
                    <div key={c.id} className="text-xs text-[var(--text-secondary)] bg-white/5 p-2 rounded-xl">
                      <strong className="text-[var(--text-primary)]">{author?.name}:</strong> {c.text}
                    </div>
                  );
                })}
                <div className="flex gap-2">
                  <GlassInput
                    className="flex-1"
                    placeholder="Add review comment..."
                    value={commentMap[doc.id] || ''}
                    onChange={(e) => setCommentMap({ ...commentMap, [doc.id]: e.target.value })}
                  />
                  <WaterPillButton
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      const txt = commentMap[doc.id];
                      if (!txt?.trim()) return;
                      await runAction(service.updateDocumentStatus, user, doc.id, doc.status, txt);
                      setCommentMap({ ...commentMap, [doc.id]: '' });
                      toast.success('Comment Added');
                    }}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                  </WaterPillButton>
                </div>
              </div>

              {(user.role === ROLES.FOUNDER || user.role === ROLES.ADMIN) && (
                <div className="flex flex-wrap gap-2 justify-end pt-1">
                  <WaterPillButton
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await runAction(service.updateDocumentStatus, user, doc.id, 'CHANGES_REQUESTED', 'Revision requested');
                      toast.info('Changes Requested', doc.title);
                    }}
                  >
                    Request Revision
                  </WaterPillButton>
                  <WaterPillButton
                    size="sm"
                    variant="emerald"
                    onClick={async () => {
                      await runAction(service.updateDocumentStatus, user, doc.id, 'APPROVED', 'Document approved');
                      toast.success('Document Approved', doc.title);
                    }}
                  >
                    <FileCheck2 className="w-3.5 h-3.5" /> Approve
                  </WaterPillButton>
                </div>
              )}
            </LiquidGlassCard>
          );
        })}
        </div>
      )}

      <GlassModal open={uploadOpen} onClose={() => setUploadOpen(false)} title="Upload Client Document">
        <form onSubmit={wrapUploadDoc(handleUpload)} className="space-y-4">
          <GlassSelect label="Project Workspace" value={form.workspaceId} onChange={(e) => setForm({ ...form, workspaceId: e.target.value })}>
            {webWorkspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </GlassSelect>
          <GlassInput label="Document Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <GlassSelect label="Document Type" value={form.documentType} onChange={(e) => setForm({ ...form, documentType: e.target.value })}>
            <option value="SRS">SRS Specification</option>
            <option value="NDA">Mutual NDA</option>
            <option value="CONTRACT">Service Contract</option>
            <option value="TECH_DOC">Technical Architecture</option>
          </GlassSelect>
          <GlassInput label="Figma Link (Optional)" value={form.figmaUrl} onChange={(e) => setForm({ ...form, figmaUrl: e.target.value })} />
          <GlassInput label="Version Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2">
            <WaterPillButton variant="ghost" onClick={() => setUploadOpen(false)}>Cancel</WaterPillButton>
            <WaterPillButton type="submit" loading={uploadingDoc}>Upload v1</WaterPillButton>
          </div>
        </form>
      </GlassModal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Document"
        message={`Delete document "${deleteTarget?.title || ''}" and its stored versions?`}
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await runAction(service.deleteDocument, user, deleteTarget.id);
            toast.success('Document Deleted', deleteTarget.title);
          } catch (err) {
            toast.error('Delete Failed', err.message);
          }
        }}
      />
    </div>
  );
}
