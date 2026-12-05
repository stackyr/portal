import { apiClient, USE_MOCK_API } from '../services/api';

const TEXT_EXTENSIONS = new Set([
  'js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs',
  'css', 'scss', 'sass', 'less',
  'html', 'htm', 'svg', 'xml', 'json',
  'md', 'txt', 'env', 'example', 'gitignore',
  'yml', 'yaml', 'toml', 'ini',
  'dart', 'kt', 'kts', 'java', 'gradle', 'swift',
  'py', 'sh', 'sql', 'prisma', 'graphql',
]);

export function isTextCodeFile(filename = '') {
  const lower = String(filename).toLowerCase();
  if (lower.startsWith('.env') || lower === 'dockerfile' || lower === 'makefile') return true;
  const ext = lower.includes('.') ? lower.split('.').pop() : '';
  return TEXT_EXTENSIONS.has(ext);
}

export function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readAsText(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    r.readAsText(file);
  });
}

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    r.readAsDataURL(file);
  });
}

/**
 * Reads uploaded FileList (from multi-file or webkitdirectory folder upload)
 * preserving full relative folder paths.
 */
export async function readUploadedFiles(fileList) {
  const files = Array.from(fileList || []);
  const results = [];
  for (const file of files) {
    // Skip hidden OS/build junk folders
    const relPath = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
    if (relPath.includes('/node_modules/') || relPath.includes('/.git/') || relPath.endsWith('.DS_Store')) {
      continue;
    }
    const isText = isTextCodeFile(file.name);
    if (isText && file.size <= 512 * 1024) {
      const content = await readAsText(file);
      results.push({
        path: relPath,
        name: file.name,
        size: file.size,
        content,
        isBinary: false,
      });
    } else if (file.size <= 1.5 * 1024 * 1024) {
      const dataUrl = await readAsDataUrl(file);
      results.push({
        path: relPath,
        name: file.name,
        size: file.size,
        content: dataUrl,
        isBinary: true,
      });
    }
  }
  return results;
}

/**
 * Inspects a .zip file: extracts manifest + optional text code files,
 * and stores the zip DataURL for direct package download.
 */
export async function processZipUpload(zipFile, { extractCode = false } = {}) {
  if (!zipFile) throw new Error('No ZIP file selected.');
  if (zipFile.size > 3.5 * 1024 * 1024) {
    throw new Error('Archive exceeds 3.5 MB browser sandbox limit. Keep packages under 3.5 MB in Phase 1.');
  }
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(zipFile);
  const manifest = [];
  const extractedFiles = [];

  const entries = Object.values(zip.files).filter((entry) => !entry.dir);
  for (const entry of entries) {
    const cleanPath = entry.name.replace(/\\/g, '/');
    if (cleanPath.includes('node_modules/') || cleanPath.includes('.git/') || cleanPath.endsWith('.DS_Store')) {
      continue;
    }
    manifest.push(cleanPath);
    if (extractCode && isTextCodeFile(cleanPath) && extractedFiles.length < 80) {
      const content = await entry.async('string');
      extractedFiles.push({
        path: cleanPath,
        name: cleanPath.split('/').pop(),
        size: content.length,
        content,
        isBinary: false,
      });
    }
  }

  const dataUrl = await readAsDataUrl(zipFile);
  return {
    zipPackage: {
      fileName: zipFile.name,
      size: zipFile.size,
      dataUrl,
      manifest,
    },
    extractedFiles,
  };
}

/**
 * Builds a hierarchical folder/file tree from flat file paths.
 */
export function buildFolderTree(files = []) {
  const root = { name: 'root', type: 'folder', path: '', children: [] };

  for (const file of files) {
    const parts = String(file.path || file.name).split('/').filter(Boolean);
    let current = root;
    parts.forEach((part, idx) => {
      const isLast = idx === parts.length - 1;
      const curPath = parts.slice(0, idx + 1).join('/');
      if (isLast) {
        current.children.push({
          name: part,
          type: 'file',
          path: curPath,
          file,
        });
      } else {
        let folder = current.children.find((c) => c.type === 'folder' && c.name === part);
        if (!folder) {
          folder = { name: part, type: 'folder', path: curPath, children: [] };
          current.children.push(folder);
        }
        current = folder;
      }
    });
  }

  const sortTree = (node) => {
    if (!node.children) return node;
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    node.children.forEach(sortTree);
    return node;
  };

  return sortTree(root);
}

/**
 * Downloads a single file from a library module.
 */
export function downloadSingleFile(file) {
  if (!file) return;
  if (file.isBinary && String(file.content || '').startsWith('data:')) {
    const a = document.createElement('a');
    a.href = file.content;
    a.download = file.name || 'file';
    a.click();
    return;
  }
  const blob = new Blob([file.content || ''], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name || 'code.txt';
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Downloads a complete library item:
 * - If uploaded as ZIP/file package, downloads original archive directly.
 * - If multi-file / folder project, packs folder structure into a real .zip using JSZip.
 */
export async function downloadLibrarySource(item) {
  if (!item) return;

  if (!USE_MOCK_API && item.id && (item.zipPackage?.storageKey || item.zipPackage?.storageUrl)) {
    const res = await apiClient.get(`/library/${item.id}/download`, { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = item.zipPackage?.fileName || `${item.title}.zip`;
    a.click();
    URL.revokeObjectURL(url);
    return;
  }

  if (item.zipPackage?.dataUrl) {
    const a = document.createElement('a');
    a.href = item.zipPackage.dataUrl;
    a.download = item.zipPackage.fileName || `${item.title}.zip`;
    a.click();
    return;
  }

  const slug = String(item.title || 'module')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const files = item.files?.length
    ? item.files
    : [
        {
          path: `${slug}.${item.category === 'MOBILE_FLUTTER' ? 'dart' : item.category === 'MOBILE_KOTLIN' ? 'kt' : item.category === 'BACKEND_API' ? 'js' : 'jsx'}`,
          content: item.code || '',
          isBinary: false,
        },
      ];

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const rootFolder = zip.folder(`${slug}-${item.version || 'v1'}`);

  files.forEach((f) => {
    const cleanPath = String(f.path || f.name).replace(/^\/+/, '');
    if (f.isBinary && String(f.content || '').startsWith('data:')) {
      const base64 = f.content.split(',')[1];
      if (base64) rootFolder.file(cleanPath, base64, { base64: true });
    } else {
      rootFolder.file(cleanPath, f.content || '');
    }
  });

  if (item.envTemplate) {
    rootFolder.file('.env.example', item.envTemplate);
  }
  rootFolder.file(
    'README.md',
    `# ${item.title} (${item.version || 'v1.0.0'})\n\n${item.description}\n\n## Dependencies\n${(item.dependencies || []).join(', ')}\n\n## Documentation\n${item.documentation || ''}\n`
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}-${item.version || 'v1'}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
