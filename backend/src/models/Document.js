import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const docVersionSchema = new mongoose.Schema(
  {
    version: { type: String, required: true },
    uploadedAt: { type: String, required: true },
    notes: { type: String, default: '' },
    fileName: { type: String, default: '' },
    storageKey: { type: String, default: '' },
    fileUrl: { type: String, default: '' },
  },
  { _id: false }
);

const docCommentSchema = new mongoose.Schema(
  {
    id: { type: String, default: () => uid('dc') },
    authorId: { type: String, ref: 'User', required: true },
    text: { type: String, required: true },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('doc') },
    workspaceId: { type: String, ref: 'Workspace', required: true, index: true },
    title: { type: String, required: true, trim: true },
    documentType: {
      type: String,
      enum: ['SRS', 'NDA', 'CONTRACT', 'DESIGN_SPEC'],
      default: 'SRS',
    },
    status: {
      type: String,
      enum: ['UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED'],
      default: 'UNDER_REVIEW',
    },
    uploadedBy: { type: String, ref: 'User', required: true },
    approvedBy: { type: String, ref: 'User', default: null },
    figmaUrl: { type: String, default: '' },
    versions: { type: [docVersionSchema], default: [] },
    comments: { type: [docCommentSchema], default: [] },
  },
  { timestamps: true }
);

documentSchema.plugin(toJsonPlugin);

export const Document = mongoose.model('Document', documentSchema);
