import React, { useRef, useState } from 'react';
import {
  FileArchive,
  FileCode2,
  FolderUp,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { formatBytes, processZipUpload, readUploadedFiles } from '../../utils/codeDownload';
import { ROLES } from '../../utils/permissions';
import GlassModal from '../modals/GlassModal';
import WaterPillButton from '../glass/WaterPillButton';
import { GlassInput, GlassSelect, GlassTextarea } from '../forms/FormControls';
import Badge from '../ui/Badge';
import { useAsyncSubmit } from '../../hooks/useAsyncSubmit';

export default function LibrarySubmissionModal({
  open,
  onClose,
  user,
  division = 'WEB',
  categories = [],
  defaultCategory,
  onSubmitModule,
}) {
  const { toast } = useToast();
  const [submittingModule, wrapModuleSubmit] = useAsyncSubmit();
  const multiFileRef = useRef(null);
  const folderRef = useRef(null);
  const zipExtractRef = useRef(null);
  const zipPackageRef = useRef(null);

  const [packageMode, setPackageMode] = useState('FOLDER_FILES'); // 'FOLDER_FILES' | 'ZIP_PACKAGE'
  const [form, setForm] = useState({
    title: '',
    description: '',
    category: defaultCategory || categories[0]?.value || 'FRONTEND_UI',
    techStack: division === 'APPS' ? 'Flutter, Dart' : 'React, Tailwind CSS',
    version: 'v1.0.0',
    dependencies: '',
    envTemplate: '# Configure required environment variables',
    documentation: '',
  });

  const [files, setFiles] = useState([]);
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [newFilePath, setNewFilePath] = useState('');
  const [zipPackage, setZipPackage] = useState(null);

  const handleMultiOrFolderUpload = async (e) => {
    const list = e.target.files;
    if (!list?.length) return;
    try {
      const parsed = await readUploadedFiles(list);
      if (!parsed.length) {
        toast.warning('No Supported Files', 'Make sure files are under 1.5 MB each.');
        return;
      }
      setFiles((prev) => {
        const merged = [...prev];
        parsed.forEach((p) => {
          const existingIdx = merged.findIndex((m) => m.path === p.path);
          if (existingIdx >= 0) merged[existingIdx] = p;
          else merged.push(p);
        });
        return merged;
      });
      toast.success('Files Added', `Loaded ${parsed.length} file(s) with folder paths.`);
    } catch (err) {
      toast.error('Upload Error', err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleZipExtractCode = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await processZipUpload(file, { extractCode: true });
      if (!res.extractedFiles.length) {
        toast.warning('No Text Code Files in ZIP', 'Switched to Download-Only ZIP Package mode.');
        setPackageMode('ZIP_PACKAGE');
        setZipPackage(res.zipPackage);
      } else {
        setFiles(res.extractedFiles);
        setSelectedFileIdx(0);
        if (!form.title) setForm((f) => ({ ...f, title: file.name.replace(/\.zip$/i, '') }));
        toast.success('ZIP Extracted', `Extracted ${res.extractedFiles.length} code files into folder tree.`);
      }
    } catch (err) {
      toast.error('ZIP Error', err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleZipPackageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.zip')) {
        const res = await processZipUpload(file, { extractCode: false });
        setZipPackage(res.zipPackage);
        if (!form.title) setForm((f) => ({ ...f, title: file.name.replace(/\.zip$/i, '') }));
        toast.success('ZIP Package Attached', `${file.name} (${res.zipPackage.manifest.length} entries)`);
      } else {
        const reader = new FileReader();
        reader.onload = () => {
          setZipPackage({
            fileName: file.name,
            size: file.size,
            dataUrl: String(reader.result || ''),
            manifest: [file.name],
          });
          if (!form.title) setForm((f) => ({ ...f, title: file.name }));
          toast.success('Package File Attached', file.name);
        };
        reader.readAsDataURL(file);
      }
    } catch (err) {
      toast.error('Attachment Error', err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleAddManualFile = () => {
    const clean = newFilePath.trim().replace(/^\/+/, '');
    if (!clean) return;
    setFiles((prev) => [
      ...prev,
      {
        path: clean,
        name: clean.split('/').pop(),
        size: 0,
        content: `// ${clean}\n`,
        isBinary: false,
      },
    ]);
    setSelectedFileIdx(files.length);
    setNewFilePath('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (packageMode === 'ZIP_PACKAGE' && !zipPackage) {
      return toast.warning('Package Required', 'Upload a .zip or package file to submit.');
    }
    if (packageMode === 'FOLDER_FILES' && files.length === 0) {
      return toast.warning('Files Required', 'Upload a folder, multiple files, or add at least one code file.');
    }

    onSubmitModule({
      ...form,
      division,
      packageMode,
      files: packageMode === 'FOLDER_FILES' ? files : [],
      zipPackage: packageMode === 'ZIP_PACKAGE' ? zipPackage : null,
      code: packageMode === 'FOLDER_FILES' ? files[0]?.content || '' : '',
    });

    setFiles([]);
    setZipPackage(null);
    setForm({
      title: '',
      description: '',
      category: defaultCategory || categories[0]?.value || 'FRONTEND_UI',
      techStack: division === 'APPS' ? 'Flutter, Dart' : 'React, Tailwind CSS',
      version: 'v1.0.0',
      dependencies: '',
      envTemplate: '# Configure required environment variables',
      documentation: '',
    });
  };

  const activeFile = files[selectedFileIdx] || null;

  return (
    <GlassModal
      open={open}
      onClose={onClose}
      maxWidth="max-w-3xl"
      title={user?.role === ROLES.FOUNDER ? 'Add Library Module / Package' : 'Submit to Library (Approval Required)'}
      subtitle={
        user?.role === ROLES.FOUNDER
          ? 'Published immediately to authorized division members'
          : 'Staff & Admin uploads require Founder approval before becoming public'
      }
    >
      <form onSubmit={wrapModuleSubmit(handleSubmit)} className="space-y-4">
        {/* Package Mode Selector */}
        <div className="grid sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => setPackageMode('FOLDER_FILES')}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              packageMode === 'FOLDER_FILES'
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15'
                : 'border-[var(--border-primary)] bg-[var(--surface-secondary)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <FileCode2 className="w-4 h-4 text-[var(--accent-primary)]" /> Folder & Multi-File Code
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1">
              Upload folder or multiple code files. Displays folder tree with per-file Copy & ZIP Download.
            </p>
          </button>

          <button
            type="button"
            onClick={() => setPackageMode('ZIP_PACKAGE')}
            className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
              packageMode === 'ZIP_PACKAGE'
                ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/15'
                : 'border-[var(--border-primary)] bg-[var(--surface-secondary)]'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <FileArchive className="w-4 h-4 text-[var(--accent-primary)]" /> ZIP / File Package (Download Only)
            </div>
            <p className="text-[11px] text-[var(--text-secondary)] mt-1">
              Upload a .zip archive or file package. Direct Download only — no Copy option.
            </p>
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <GlassInput label="Module / Package Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <GlassSelect label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {categories.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </GlassSelect>
          <GlassInput label="Tech Stack (comma separated)" value={form.techStack} onChange={(e) => setForm({ ...form, techStack: e.target.value })} />
          <GlassInput label="Version" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} />
        </div>

        <GlassTextarea label="Description" required rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />

        {/* Upload Zone */}
        {packageMode === 'FOLDER_FILES' ? (
          <div className="p-4 rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Project Files & Folder Structure ({files.length})
              </span>
              <div className="flex flex-wrap gap-2">
                <input
                  ref={folderRef}
                  type="file"
                  webkitdirectory=""
                  directory=""
                  multiple
                  onChange={handleMultiOrFolderUpload}
                  className="hidden"
                />
                <input
                  ref={multiFileRef}
                  type="file"
                  multiple
                  onChange={handleMultiOrFolderUpload}
                  className="hidden"
                />
                <input
                  ref={zipExtractRef}
                  type="file"
                  accept=".zip"
                  onChange={handleZipExtractCode}
                  className="hidden"
                />
                <WaterPillButton size="sm" variant="ghost" onClick={() => folderRef.current?.click()}>
                  <FolderUp className="w-3.5 h-3.5" /> Upload Folder
                </WaterPillButton>
                <WaterPillButton size="sm" variant="ghost" onClick={() => multiFileRef.current?.click()}>
                  <Upload className="w-3.5 h-3.5" /> Multiple Files
                </WaterPillButton>
                <WaterPillButton size="sm" variant="ghost" onClick={() => zipExtractRef.current?.click()}>
                  <FileArchive className="w-3.5 h-3.5" /> Extract from ZIP
                </WaterPillButton>
              </div>
            </div>

            <div className="flex gap-2">
              <GlassInput
                className="flex-1"
                placeholder="Or add file path manually (e.g. src/hooks/useAuth.js)"
                value={newFilePath}
                onChange={(e) => setNewFilePath(e.target.value)}
              />
              <WaterPillButton size="sm" variant="ghost" onClick={handleAddManualFile}>
                <Plus className="w-3.5 h-3.5" /> Add File
              </WaterPillButton>
            </div>

            {files.length > 0 && (
              <div className="grid sm:grid-cols-12 gap-3 pt-2">
                <div className="sm:col-span-5 max-h-48 overflow-y-auto glass-scroll space-y-1">
                  {files.map((f, idx) => (
                    <div
                      key={f.path}
                      onClick={() => setSelectedFileIdx(idx)}
                      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs cursor-pointer ${
                        idx === selectedFileIdx
                          ? 'bg-[var(--accent-primary)]/20 text-[var(--text-primary)] border border-[var(--accent-primary)]/40'
                          : 'bg-white/[0.03] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="truncate font-mono text-[11px]">{f.path}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFiles((prev) => prev.filter((_, i) => i !== idx));
                          setSelectedFileIdx(0);
                        }}
                        className="text-red-400 hover:text-red-300 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="sm:col-span-7">
                  {activeFile && !activeFile.isBinary ? (
                    <GlassTextarea
                      label={`Edit ${activeFile.path}`}
                      rows={6}
                      value={activeFile.content}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFiles((prev) => {
                          const next = [...prev];
                          next[selectedFileIdx] = { ...next[selectedFileIdx], content: val, size: val.length };
                          return next;
                        });
                      }}
                    />
                  ) : activeFile ? (
                    <div className="p-4 rounded-xl bg-black/30 text-xs text-[var(--text-secondary)]">
                      Binary file attached ({formatBytes(activeFile.size)})
                    </div>
                  ) : null}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-5 rounded-2xl bg-[var(--surface-secondary)] border border-dashed border-[var(--border-primary)] text-center space-y-3">
            <input ref={zipPackageRef} type="file" onChange={handleZipPackageUpload} className="hidden" />
            <FileArchive className="w-8 h-8 mx-auto text-[var(--accent-primary)]" />
            <div>
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                {zipPackage ? `${zipPackage.fileName} (${formatBytes(zipPackage.size)})` : 'Attach .ZIP or Downloadable File Package'}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Stored as a downloadable package (copy button disabled).
              </p>
            </div>
            <WaterPillButton size="sm" onClick={() => zipPackageRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" /> {zipPackage ? 'Replace Package' : 'Choose ZIP / File'}
            </WaterPillButton>
            {zipPackage?.manifest?.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                <Badge tone="cyan">{zipPackage.manifest.length} files inside archive</Badge>
              </div>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <GlassInput label="Dependencies (comma separated)" value={form.dependencies} onChange={(e) => setForm({ ...form, dependencies: e.target.value })} />
          <GlassInput label="Documentation / Setup Summary" value={form.documentation} onChange={(e) => setForm({ ...form, documentation: e.target.value })} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <WaterPillButton variant="ghost" onClick={onClose}>Cancel</WaterPillButton>
          <WaterPillButton type="submit" loading={submittingModule}>
            {user?.role === ROLES.FOUNDER ? 'Save & Publish' : 'Submit for Founder Approval'}
          </WaterPillButton>
        </div>
      </form>
    </GlassModal>
  );
}
