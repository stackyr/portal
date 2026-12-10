import { deleteObject, uploadObject } from '../config/storage.js';
import { ApiError } from '../middleware/errorHandler.js';
import { ClientIntake, CompanySettings, Document, Quotation, Workspace } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import { calculateQuotationTotals } from '../utils/calculations.js';
import { canAccessDivision } from '../utils/permissions.js';
import { asyncHandler, uid } from '../utils/uid.js';

function assertWebAccess(user) {
  if (!canAccessDivision(user, 'WEB')) {
    throw new ApiError(403, 'Access restricted to STACKYR Web division or executive oversight.');
  }
}

export const listClientIntakes = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const rows = await ClientIntake.find().sort({ createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const createClientIntake = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const payload = req.body;
  const wsId = uid('ws');

  const ws = await Workspace.create({
    _id: wsId,
    name: `${payload.clientName} Web Platform`,
    description: payload.requirements,
    division: 'WEB',
    workspaceType: 'CLIENT_WEB',
    clientOrAppInfo: payload.clientName,
    stage: 'REQUIREMENT_INTAKE',
    teamLeaderId: req.user.id,
    memberIds: [req.user.id],
    roleAssignments: { [req.user.id]: 'Project Lead' },
    startDate: new Date().toISOString().slice(0, 10),
    deadline: payload.deadline || new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10),
    progressPercent: 10,
    status: 'DRAFT',
  });

  const intake = await ClientIntake.create({
    _id: uid('int'),
    ...payload,
    linkedWorkspaceId: ws.id,
    createdAt: new Date().toISOString().slice(0, 10),
  });

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN'],
    division: 'WEB',
    category: 'CREATE',
    type: 'CLIENT_INTAKE_CREATED',
    title: 'New Client Intake Received',
    message: `${payload.clientName} (${payload.businessCategory || 'Web'}) generated project draft "${ws.name}".`,
    link: `/workspaces/${ws.id}`,
  });

  await appendAudit({
    actor: req.user,
    action: 'CLIENT_INTAKE_CREATED',
    resourceType: 'WorkspaceGroup',
    resourceId: ws.id,
    metadata: `Intake for ${payload.clientName} auto-generated project draft`,
    req,
  });

  return res.status(201).json({
    data: { intake: intake.toJSON(), workspace: ws.toJSON() },
    message: 'Client intake logged & draft workspace generated.',
  });
});

export const listQuotations = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const rows = await Quotation.find().sort({ createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const createQuotation = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const payload = req.body;
  const settings = await CompanySettings.findById('global').lean();
  const taxPercent = Number(payload.taxPercent ?? settings?.defaultTaxPercent ?? 18);

  const totals = calculateQuotationTotals({
    items: payload.items,
    discountType: payload.discountType || 'FLAT',
    discountValue: payload.discountValue || 0,
    taxPercent,
  });

  const quotation = await Quotation.create({
    _id: `QT-${new Date().getFullYear()}-${Math.floor(110 + Math.random() * 889)}-${Math.random()
      .toString(36)
      .slice(2, 4)
      .toUpperCase()}`,
    workspaceId: payload.workspaceId || null,
    projectTitle: payload.projectTitle,
    clientName: payload.clientName,
    clientEmail: payload.clientEmail || '',
    items: payload.items,
    discountType: payload.discountType || 'FLAT',
    discountValue: Number(payload.discountValue) || 0,
    taxPercent,
    ...totals,
    status: 'PENDING_FOUNDER',
    approvedBy: null,
    approvedAt: null,
    createdAt: new Date().toISOString().slice(0, 10),
  });

  const json = quotation.toJSON();
  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN'],
    division: 'WEB',
    category: 'APPROVAL',
    type: 'QUOTATION_PENDING',
    title: 'New Quotation Pending Approval',
    message: `${json.id} for ${json.clientName} (${json.totalINR} INR) awaits approval.`,
    link: '/approvals',
  });

  return res.status(201).json({ data: json, message: 'Quotation generated and queued for review.' });
});

export const reviewQuotation = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const q = await Quotation.findById(req.params.id);
  if (!q) throw new ApiError(404, 'Quotation not found.');

  q.status = status;
  q.approvedBy = req.user.id;
  q.approvedAt = new Date().toISOString().slice(0, 10);
  await q.save();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN'],
    division: 'WEB',
    category: status === 'APPROVED' ? 'COMPLETE' : 'STATUS',
    type: `QUOTATION_${status}`,
    title: `Quotation ${status}`,
    message: `${q.id} (${q.projectTitle}) was ${status.toLowerCase()} by ${req.user.name}.`,
    link: '/web/quotations',
  });

  await appendAudit({
    actor: req.user,
    action: `QUOTATION_${status}`,
    resourceType: 'Quotation',
    resourceId: q.id,
    metadata: `${status} quotation for ${q.clientName}`,
    req,
  });

  return res.json({ data: q.toJSON(), message: `Quotation marked ${status}.` });
});

export const listDocuments = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const rows = await Document.find().sort({ createdAt: -1 });
  return res.json({ data: rows.map((r) => r.toJSON()) });
});

export const createDocument = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const payload = req.body;
  const docId = uid('doc');
  let storageKey = '';
  let fileUrl = '';
  let fileName = payload.fileName || `${payload.title.replace(/\s+/g, '_')}_v1.pdf`;

  if (req.file?.buffer) {
    fileName = req.file.originalname || fileName;
    const uploaded = await uploadObject({
      key: `documents/${docId}/v1_${fileName}`,
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
      resourceType: 'raw',
    });
    storageKey = uploaded.key;
    fileUrl = uploaded.url;
  }

  const doc = await Document.create({
    _id: docId,
    workspaceId: payload.workspaceId,
    title: payload.title,
    documentType: payload.documentType || 'SRS',
    status: 'UNDER_REVIEW',
    uploadedBy: req.user.id,
    approvedBy: null,
    figmaUrl: payload.figmaUrl || '',
    versions: [
      {
        version: 'v1',
        uploadedAt: new Date().toISOString().slice(0, 10),
        notes: payload.notes || 'Initial upload',
        fileName,
        storageKey,
        fileUrl,
      },
    ],
    comments: [],
  });

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
    division: 'WEB',
    category: 'CREATE',
    type: 'DOCUMENT_CREATED',
    title: 'New Client Document Uploaded',
    message: `${req.user.name} uploaded "${doc.title}" (${doc.documentType}) for review.`,
    link: '/web/documents',
  });

  return res.status(201).json({ data: doc.toJSON(), message: 'Document created.' });
});

export const addDocumentVersion = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const doc = await Document.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Document not found.');

  const nextV = `v${doc.versions.length + 1}`;
  let storageKey = '';
  let fileUrl = '';
  let fileName = req.body.fileName || `${doc.title.replace(/\s+/g, '_')}_${nextV}.pdf`;

  if (req.file?.buffer) {
    fileName = req.file.originalname || fileName;
    const uploaded = await uploadObject({
      key: `documents/${doc.id}/${nextV}_${fileName}`,
      buffer: req.file.buffer,
      contentType: req.file.mimetype,
      resourceType: 'raw',
    });
    storageKey = uploaded.key;
    fileUrl = uploaded.url;
  }

  doc.versions.push({
    version: nextV,
    uploadedAt: new Date().toISOString().slice(0, 10),
    notes: req.body.notes || `Updated ${nextV}`,
    fileName,
    storageKey,
    fileUrl,
  });
  doc.status = 'UNDER_REVIEW';
  await doc.save();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN'],
    division: 'WEB',
    category: 'STATUS',
    type: 'DOCUMENT_VERSION',
    title: 'Document Version Updated',
    message: `${req.user.name} uploaded ${nextV} for "${doc.title}".`,
    link: '/web/documents',
  });

  return res.json({ data: doc.toJSON(), message: `Added ${nextV} to document.` });
});

export const updateDocumentStatus = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const { status, comment = '' } = req.body;
  const doc = await Document.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Document not found.');

  doc.status = status;
  if (status === 'APPROVED') doc.approvedBy = req.user.id;
  if (comment) {
    doc.comments.push({
      id: uid('dc'),
      authorId: req.user.id,
      text: comment,
      createdAt: new Date().toISOString(),
    });
  }
  await doc.save();

  await pushNotification({
    recipientRoles: ['FOUNDER', 'ADMIN', 'STAFF'],
    recipientUserIds: [doc.uploadedBy].filter(Boolean),
    division: 'WEB',
    category: status === 'APPROVED' ? 'COMPLETE' : 'STATUS',
    type: 'DOCUMENT_STATUS_CHANGED',
    title: `Document ${status}`,
    message: `"${doc.title}" marked ${status} by ${req.user.name}.`,
    link: '/web/documents',
  });

  return res.json({ data: doc.toJSON(), message: `Document marked ${status}.` });
});

export const deleteClientIntake = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const intake = await ClientIntake.findById(req.params.id);
  if (!intake) throw new ApiError(404, 'Client intake not found.');

  await ClientIntake.deleteOne({ _id: intake.id });
  await appendAudit({
    actor: req.user,
    action: 'CLIENT_INTAKE_DELETED',
    resourceType: 'ClientIntake',
    resourceId: intake.id,
    metadata: `Deleted client intake for ${intake.clientName}`,
    req,
  });

  return res.json({ data: { id: intake.id, deleted: true }, message: 'Client intake deleted.' });
});

export const deleteQuotation = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const q = await Quotation.findById(req.params.id);
  if (!q) throw new ApiError(404, 'Quotation not found.');

  await Quotation.deleteOne({ _id: q.id });
  await appendAudit({
    actor: req.user,
    action: 'QUOTATION_DELETED',
    resourceType: 'Quotation',
    resourceId: q.id,
    metadata: `Deleted quotation "${q.projectTitle}" (${q.clientName})`,
    req,
  });

  return res.json({ data: { id: q.id, deleted: true }, message: 'Quotation deleted.' });
});

export const deleteDocument = asyncHandler(async (req, res) => {
  assertWebAccess(req.user);
  const doc = await Document.findById(req.params.id);
  if (!doc) throw new ApiError(404, 'Document not found.');

  for (const v of doc.versions || []) {
    if (v.storageKey) {
      await deleteObject(v.storageKey, 'raw').catch(() => {});
    }
  }
  await Document.deleteOne({ _id: doc.id });

  await appendAudit({
    actor: req.user,
    action: 'DOCUMENT_DELETED',
    resourceType: 'Document',
    resourceId: doc.id,
    metadata: `Deleted document "${doc.title}"`,
    req,
  });

  return res.json({ data: { id: doc.id, deleted: true }, message: 'Document deleted.' });
});
