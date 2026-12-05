import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const libraryFileSchema = new mongoose.Schema(
  {
    path: { type: String, required: true },
    name: { type: String, required: true },
    size: { type: Number, default: 0 },
    content: { type: String, default: '' },
    isBinary: { type: Boolean, default: false },
    storageKey: { type: String, default: '' },
  },
  { _id: false }
);

const libraryItemSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('lib') },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    division: { type: String, enum: ['WEB', 'APPS'], required: true, index: true },
    category: {
      type: String,
      enum: [
        'FRONTEND_UI',
        'BACKEND_API',
        'FULL_PROJECT',
        'MOBILE_FLUTTER',
        'MOBILE_RN',
        'MOBILE_KOTLIN',
      ],
      default: 'FRONTEND_UI',
    },
    techStack: { type: [String], default: [] },
    version: { type: String, default: 'v1.0.0' },
    authorId: { type: String, ref: 'User', required: true },
    isPublished: { type: Boolean, default: false, index: true },
    approvalStatus: {
      type: String,
      enum: ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'DRAFT'],
      default: 'PENDING_APPROVAL',
    },
    reviewComment: { type: String, default: '' },
    packageMode: {
      type: String,
      enum: ['FOLDER_FILES', 'ZIP_PACKAGE'],
      default: 'FOLDER_FILES',
    },
    files: { type: [libraryFileSchema], default: [] },
    zipPackage: {
      type: new mongoose.Schema(
        {
          fileName: { type: String, default: '' },
          size: { type: Number, default: 0 },
          storageKey: { type: String, default: '' },
          storageUrl: { type: String, default: '' },
          manifest: { type: [String], default: [] },
        },
        { _id: false }
      ),
      default: null,
    },
    usageCount: { type: Number, default: 1, min: 0 },
    previewType: { type: String, default: 'code' },
    dependencies: { type: [String], default: [] },
    envTemplate: { type: String, default: '# Configure env variables' },
    documentation: { type: String, default: '' },
    code: { type: String, default: '// Reusable module code' },
    versions: { type: [String], default: [] },
    createdAt: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  },
  { timestamps: { createdAt: 'systemCreatedAt', updatedAt: true } }
);

libraryItemSchema.plugin(toJsonPlugin);

export const LibraryItem = mongoose.model('LibraryItem', libraryItemSchema);
