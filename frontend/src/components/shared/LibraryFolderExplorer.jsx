import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  Folder,
  FolderOpen,
} from 'lucide-react';
import {
  buildFolderTree,
  downloadLibrarySource,
  downloadSingleFile,
  formatBytes,
} from '../../utils/codeDownload';
import { useToast } from '../../contexts/ToastContext';
import LiquidGlassCard from '../glass/LiquidGlassCard';
import WaterPillButton from '../glass/WaterPillButton';
import Badge from '../ui/Badge';

export default function LibraryFolderExplorer({ item }) {
  const { toast } = useToast();

  const isDownloadOnlyPackage =
    item.packageMode === 'ZIP_PACKAGE' ||
    (Boolean(item.zipPackage?.dataUrl) && (!item.files || item.files.length === 0));

  const files = useMemo(() => {
    if (item.files?.length) return item.files;
    if (item.code) {
      return [
        {
          path: item.category === 'BACKEND_API' ? 'src/controller.js' : 'src/Component.jsx',
          name: item.category === 'BACKEND_API' ? 'controller.js' : 'Component.jsx',
          size: item.code.length,
          content: item.code,
          isBinary: false,
        },
      ];
    }
    return [];
  }, [item]);

  const tree = useMemo(() => buildFolderTree(files), [files]);
  const [selectedPath, setSelectedPath] = useState(() => files[0]?.path || '');
  const [expandedFolders, setExpandedFolders] = useState(() => {
    const map = {};
    files.forEach((f) => {
      const parts = String(f.path).split('/');
      for (let i = 1; i < parts.length; i++) {
        map[parts.slice(0, i).join('/')] = true;
      }
    });
    return map;
  });

  const activeFile = files.find((f) => f.path === selectedPath) || files[0] || null;

  const toggleFolder = (path) => {
    setExpandedFolders((prev) => ({ ...prev, [path]: !prev[path] }));
  };

  const renderNode = (node, depth = 0) => {
    if (node.type === 'folder') {
      const isOpen = expandedFolders[node.path] !== false;
      return (
        <div key={node.path}>
          <button
            type="button"
            onClick={() => toggleFolder(node.path)}
            style={{ paddingLeft: `${depth * 14 + 10}px` }}
            className="w-full flex items-center gap-2 py-1.5 pr-3 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-white/[0.06] transition cursor-pointer"
          >
            {isOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-secondary)] shrink-0" />
            )}
            {isOpen ? (
              <FolderOpen className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            ) : (
              <Folder className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            )}
            <span className="truncate">{node.name}</span>
          </button>
          {isOpen && node.children.map((child) => renderNode(child, depth + 1))}
        </div>
      );
    }

    const active = activeFile?.path === node.path;
    return (
      <button
        key={node.path}
        type="button"
        onClick={() => setSelectedPath(node.path)}
        style={{ paddingLeft: `${depth * 14 + 26}px` }}
        className={`w-full flex items-center justify-between gap-2 py-1.5 pr-3 rounded-xl text-xs transition cursor-pointer ${
          active
            ? 'bg-[var(--accent-primary)]/18 text-[var(--text-primary)] border border-[var(--accent-primary)]/40 font-semibold'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/[0.04] border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
          <span className="truncate">{node.name}</span>
        </span>
        <span className="text-[10px] opacity-60 shrink-0">{formatBytes(node.file.size)}</span>
      </button>
    );
  };

  // Mode 1: Downloadable ZIP / Package Attachment (NO copy option)
  if (isDownloadOnlyPackage) {
    const pkg = item.zipPackage || {};
    return (
      <LiquidGlassCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border-primary)]">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl flex items-center justify-center bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/35 text-[var(--accent-primary)]">
              <FileArchive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                {pkg.fileName || `${item.title}.zip`}
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Downloadable Package Archive • {formatBytes(pkg.size || 0)} • Copy disabled for package archives
              </p>
            </div>
          </div>
          <WaterPillButton
            onClick={() => {
              downloadLibrarySource(item);
              toast.success('Package Downloaded', pkg.fileName || item.title);
            }}
          >
            <Download className="w-4 h-4" /> Download Package
          </WaterPillButton>
        </div>

        {pkg.manifest?.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Archive Contents ({pkg.manifest.length} files)
            </div>
            <div className="max-h-56 overflow-y-auto glass-scroll p-3 rounded-2xl bg-black/30 border border-[var(--border-primary)] space-y-1 font-mono text-xs text-[var(--text-secondary)]">
              {pkg.manifest.map((p) => (
                <div key={p} className="truncate">📄 {p}</div>
              ))}
            </div>
          </div>
        )}
      </LiquidGlassCard>
    );
  }

  // Mode 2: Interactive Folder + Code File Tree (Per-file Copy + Download ZIP)
  return (
    <LiquidGlassCard className="p-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--border-primary)] bg-white/[0.02]">
        <div className="flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-[var(--accent-primary)]" />
          <span className="text-sm font-bold">Project Folder Explorer</span>
          <Badge tone="cyan">{files.length} files</Badge>
        </div>
        <WaterPillButton
          size="sm"
          onClick={() => {
            downloadLibrarySource(item);
            toast.success('ZIP Downloaded', `${item.title} packaged with folder structure.`);
          }}
        >
          <Download className="w-3.5 h-3.5" /> Download Project (.zip)
        </WaterPillButton>
      </div>

      <div className="grid lg:grid-cols-12 min-h-[340px]">
        {/* Folder Tree */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[var(--border-primary)] p-3 max-h-[420px] overflow-y-auto glass-scroll space-y-0.5 bg-black/15">
          {tree.children.map((node) => renderNode(node, 0))}
        </div>

        {/* Selected File Viewer */}
        <div className="lg:col-span-8 flex flex-col min-w-0">
          {activeFile ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--border-primary)] bg-white/[0.02]">
                <span className="font-mono text-xs text-[var(--accent-primary)] truncate">
                  {activeFile.path}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <WaterPillButton
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      downloadSingleFile(activeFile);
                      toast.success('File Downloaded', activeFile.name);
                    }}
                  >
                    <Download className="w-3.5 h-3.5" /> Download File
                  </WaterPillButton>
                  {!activeFile.isBinary && (
                    <WaterPillButton
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeFile.content || '');
                        toast.success('Code Copied', `Copied ${activeFile.path}`);
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy Code
                    </WaterPillButton>
                  )}
                </div>
              </div>

              {activeFile.isBinary ? (
                <div className="p-8 text-center text-xs text-[var(--text-secondary)] space-y-3 my-auto">
                  <FileArchive className="w-8 h-8 mx-auto text-[var(--accent-primary)]" />
                  <p>Binary/asset file ({formatBytes(activeFile.size)}). Copy disabled — use Download File above.</p>
                </div>
              ) : (
                <pre className="flex-1 p-4 text-xs font-mono overflow-auto glass-scroll max-h-[380px] text-cyan-200 leading-relaxed bg-black/35 m-0">
                  {activeFile.content}
                </pre>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)] my-auto">
              Select a file from the folder tree to inspect its source code.
            </div>
          )}
        </div>
      </div>
    </LiquidGlassCard>
  );
}
