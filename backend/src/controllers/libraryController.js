import path from 'node:path';
import JSZip from 'jszip';
import { deleteObject, getObjectBuffer, uploadObject } from '../config/storage.js';
import { ApiError } from '../middleware/errorHandler.js';
import { LibraryItem } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { canAccessDivision, hasPermission, PERMISSIONS, ROLES } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

const TEXT_EXTENSIONS = new Set([
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.json',
  '.css',
  '.html',
  '.md',
  '.txt',
  '.env',
  '.yml',
  '.yaml',
  '.dart',
  '.kt',
  '.java',
  '.xml',
  '.gradle',
  '.sh',
]);

async function extractZipMetadataAndFiles(buffer, limitFiles = 40) {
  const zip = await JSZip.loadAsync(buffer);
  const manifest = [];
  const files = [];

  const entries = Object.values(zip.files).filter((e) => !e.dir);
  for (const entry of entries) {
    manifest.push(entry.name);
    if (files.length < limitFiles) {
      const ext = path.extname(entry.name).toLowerCase();
      const isText = TEXT_EXTENSIONS.has(ext) || path.basename(entry.name).startsWith('.env');
      if (isText) {
        const text = await entry.async('string');
        files.push({
          path: entry.name,
          name: path.basename(entry.name),
          size: Buffer.byteLength(text, 'utf8'),
          isBinary: false,
          content: text.slice(0, 60000),
        });
      }
    }
  }
  return { manifest, files };
}

export const listLibraryItems = asyncHandler(async (req, res) => {
  const docs = await LibraryItem.find().sort({ createdAt: -1 });
  const visible = docs
    .map((d) => d.toJSON())
    .filter((item) => {
      if (!canAccessDivision(req.user, item.division)) return false;
      if (!item.isPublished) {
        return (
          item.authorId === req.user.id ||
          req.user.role === ROLES.ADMIN ||
          req.user.role === ROLES.FOUNDER
        );
      }
      return true;
    });
  return res.json({ data: visible });
});

export const getLibraryItemById = asyncHandler(async (req, res) => {
  const doc = await LibraryItem.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Library item not found.');
  const item = doc.toJSON();

  if (!canAccessDivision(req.user, item.division)) {
    throw new ApiError(403, 'Unauthorized division for this library item.');
  }
  if (
    !item.isPublished &&
    item.authorId !== req.user.id &&
    req.user.role !== ROLES.ADMIN &&
    req.user.role !== ROLES.FOUNDER
  ) {
    throw new ApiError(403, 'Unpublished library item is not visible to your role.');
  }

  return res.json({ data: item });
});

export const createLibraryItem = asyncHandler(async (req, res) => {
  const payload = req.body;
  const targetDiv = payload.division || 'WEB';
  if (!canAccessDivision(req.user, targetDiv)) {
    throw new ApiError(403, 'Unauthorized division for library submission.');
  }

  const itemId = uid('lib');
  const isFounder = req.user.role === ROLES.FOUNDER;
  const autoPublish = isFounder && payload.isPublished !== false && payload.isPublished !== 'false';

  let files = Array.isArray(payload.files) ? payload.files : [];
  if (typeof payload.files === 'string') {
    files = JSON.parse(payload.files);
  }
  let zipPackage = payload.zipPackage || null;

  if (req.file?.buffer) {
    const fileName = req.file.originalname || `${itemId}.zip`;
    const uploaded = await uploadObject({
      key: `library/${itemId}/${fileName}`,
      buffer: req.file.buffer,
      contentType: req.file.mimetype || 'application/zip',
    });
    const parsedZip = await extractZipMetadataAndFiles(req.file.buffer);
    zipPackage = {
      fileName,
      size: req.file.size,
      storageKey: uploaded.key,
      storageUrl: uploaded.url,
      manifest: parsedZip.manifest,
    };
    if (!files.length) {
      files = parsedZip.files;
    }
  }

  const techStack = Array.isArray(payload.techStack)
    ? payload.techStack
    : String(payload.techStack || 'React, Tailwind')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const dependencies = Array.isArray(payload.dependencies)
    ? payload.dependencies
    : String(payload.dependencies || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

  const item = await LibraryItem.create({
    _id: itemId,
    title: payload.title.trim(),
    description: payload.description.trim(),
    division: targetDiv,
    category: payload.category || 'FRONTEND_UI',
    techStack,
    version: payload.version || 'v1.0.0',
    authorId: req.user.id,
    isPublished: autoPublish,
    approvalStatus: autoPublish ? 'APPROVED' : isFounder ? 'DRAFT' : 'PENDING_APPROVAL',
    reviewComment: '',
    packageMode: payload.packageMode || (zipPackage ? 'ZIP_PACKAGE' : 'FOLDER_FILES'),
    files,
    zipPackage,
    usageCount: 1,
    previewType: payload.previewType || 'code',
    dependencies,
    envTemplate: payload.envTemplate || '# Configure env variables',
    documentation: payload.documentation || '',
    code: payload.code || '// Reusable module code',
    versions: [`${payload.version || 'v1.0.0'} — Submitted by ${req.user.name}`],
    createdAt: new Date().toISOString().slice(0, 10),
  });

  const json = item.toJSON();

  if (!autoPublish) {
    await pushNotification({
      recipientRoles: ['FOUNDER', 'ADMIN'],
      recipientUserIds: [req.user.id],
      division: targetDiv,
      category: 'APPROVAL',
      type: 'LIBRARY_SUBMISSION',
      title: 'Library Submission Awaiting Approval',
      message: `${req.user.name} (${req.user.role}) submitted "${json.title}" for publication approval.`,
      link: '/approvals',
    });
  } else {
    await pushNotification({
      recipientRoles: ['ADMIN', 'STAFF', 'FOUNDER'],
      division: targetDiv,
      category: 'CREATE',
      type: 'LIBRARY_PUBLISHED',
      title: 'New Library Module Published',
      message: `${req.user.name} published "${json.title}" (${json.version}) to ${targetDiv} Library.`,
      link: targetDiv === 'APPS' ? '/apps/starters' : `/web/library/${json.id}`,
    });
  }

  await appendAudit({
    actor: req.user,
    action: 'LIBRARY_SUBMITTED',
    resourceType: 'LibraryItem',
    resourceId: json.id,
    metadata: `${req.user.name} submitted ${json.category} item "${json.title}" (${json.approvalStatus})`,
    req,
  });

  return res.status(201).json({ data: json, message: 'Library item submitted.' });
});

export const reviewLibraryItem = asyncHandler(async (req, res) => {
  const { decision, comment = '' } = req.body;
  const item = await LibraryItem.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Library item not found.');

  if (decision === 'APPROVED') {
    item.isPublished = true;
    item.approvalStatus = 'APPROVED';
    item.reviewComment = comment || 'Approved and published.';
    await item.save();

    await pushNotification({
      recipientRoles: ['ADMIN', 'STAFF', 'FOUNDER'],
      recipientUserIds: [item.authorId],
      division: item.division,
      category: 'COMPLETE',
      type: 'LIBRARY_PUBLISHED',
      title: 'Library Module Approved & Published',
      message: `"${item.title}" (${item.version}) approved by ${req.user.name}.`,
      link: item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
    });

    await appendAudit({
      actor: req.user,
      action: 'LIBRARY_APPROVED',
      resourceType: 'LibraryItem',
      resourceId: item.id,
      metadata: `Approved & published "${item.title}"`,
      req,
    });
  } else {
    item.isPublished = false;
    item.approvalStatus = 'REJECTED';
    item.reviewComment = comment || 'Needs revision before publishing.';
    await item.save();

    await pushNotification({
      recipientRoles: ['ADMIN', 'FOUNDER'],
      recipientUserIds: [item.authorId],
      division: item.division,
      category: 'STATUS',
      type: 'LIBRARY_REJECTED',
      title: 'Library Submission Returned',
      message: `"${item.title}" requires revision: ${item.reviewComment}`,
      link: item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
    });

    await appendAudit({
      actor: req.user,
      action: 'LIBRARY_REJECTED',
      resourceType: 'LibraryItem',
      resourceId: item.id,
      metadata: `Rejected "${item.title}": ${item.reviewComment}`,
      req,
    });
  }

  return res.json({ data: item.toJSON(), message: `Library item ${decision.toLowerCase()}.` });
});

export const togglePublishLibraryItem = asyncHandler(async (req, res) => {
  const item = await LibraryItem.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Library item not found.');

  const nextState =
    req.body?.isPublished !== undefined ? Boolean(req.body.isPublished) : !item.isPublished;
  item.isPublished = nextState;
  item.approvalStatus = nextState ? 'APPROVED' : 'DRAFT';
  await item.save();

  if (nextState) {
    await pushNotification({
      recipientRoles: ['ADMIN', 'STAFF', 'FOUNDER'],
      division: item.division,
      category: 'COMPLETE',
      type: 'LIBRARY_PUBLISHED',
      title: 'Library Module Published',
      message: `${item.title} (${item.version}) is now live in ${item.division} Library.`,
      link: item.division === 'APPS' ? '/apps/starters' : `/web/library/${item.id}`,
    });
  }

  await appendAudit({
    actor: req.user,
    action: nextState ? 'LIBRARY_PUBLISHED' : 'LIBRARY_UNPUBLISHED',
    resourceType: 'LibraryItem',
    resourceId: item.id,
    metadata: item.title,
    req,
  });

  return res.json({ data: item.toJSON(), message: 'Publication status updated.' });
});

export const downloadLibraryItem = asyncHandler(async (req, res) => {
  const item = await LibraryItem.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Library item not found.');
  if (!canAccessDivision(req.user, item.division)) {
    throw new ApiError(403, 'Unauthorized division for download.');
  }
  if (
    !item.isPublished &&
    item.authorId !== req.user.id &&
    !hasPermission(req.user, PERMISSIONS.LIBRARY_PUBLISH)
  ) {
    throw new ApiError(403, 'Unpublished library packages cannot be downloaded.');
  }

  item.usageCount = (item.usageCount || 0) + 1;
  await item.save();

  const safeSlug = item.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  if (item.zipPackage?.storageKey || item.zipPackage?.storageUrl) {
    const { buffer } = await getObjectBuffer(item.zipPackage.storageKey, {
      url: item.zipPackage.storageUrl,
      resourceType: 'raw',
    });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${item.zipPackage.fileName || `${safeSlug}.zip`}"`
    );
    return res.send(buffer);
  }

  const zip = new JSZip();
  if (item.files?.length) {
    for (const f of item.files) {
      zip.file(f.path || f.name, f.content || '');
    }
  } else {
    zip.file('index.js', item.code || '// STACKYR Module');
  }
  zip.file('README.md', `# ${item.title} (${item.version})\n\n${item.documentation || item.description}\n`);
  zip.file('.env.example', item.envTemplate || '');

  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${safeSlug || 'module'}.zip"`);
  return res.send(buffer);
});

export const deleteLibraryItem = asyncHandler(async (req, res) => {
  const item = await LibraryItem.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Library item not found.');

  const canDelete =
    req.user.role === ROLES.FOUNDER ||
    req.user.role === ROLES.ADMIN ||
    hasPermission(req.user, PERMISSIONS.LIBRARY_MANAGE) ||
    item.authorId === req.user.id;
  if (!canDelete) {
    throw new ApiError(403, 'Permission denied to delete this library item.');
  }

  if (item.zipPackage?.storageKey) {
    await deleteObject(item.zipPackage.storageKey, 'raw').catch(() => {});
  }
  await LibraryItem.deleteOne({ _id: item.id });

  await appendAudit({
    actor: req.user,
    action: 'LIBRARY_ITEM_DELETED',
    resourceType: 'LibraryItem',
    resourceId: item.id,
    metadata: `Deleted library item "${item.title}" (${item.division})`,
    req,
  });

  return res.json({ data: { id: item.id, deleted: true }, message: 'Library item deleted.' });
});
