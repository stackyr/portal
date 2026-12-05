import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const taskCommentSchema = new mongoose.Schema(
  {
    id: { type: String, default: () => uid('cmt') },
    authorId: { type: String, ref: 'User', required: true },
    text: { type: String, required: true },
    createdAt: { type: String, default: () => new Date().toISOString() },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('tsk') },
    workspaceId: { type: String, ref: 'Workspace', required: true, index: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    assignedTo: { type: String, ref: 'User', required: true },
    createdBy: { type: String, ref: 'User', required: true },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
      default: 'MEDIUM',
    },
    status: {
      type: String,
      enum: ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'],
      default: 'TODO',
      index: true,
    },
    reviewStatus: {
      type: String,
      enum: ['NONE', 'PENDING_REVIEW', 'APPROVED', 'REVISION_REQUIRED'],
      default: 'NONE',
    },
    reviewComment: { type: String, default: '' },
    reviewedBy: { type: String, ref: 'User', default: null },
    reviewedAt: { type: String, default: null },
    dueDate: { type: String, default: '' },
    comments: { type: [taskCommentSchema], default: [] },
    attachments: { type: [String], default: [] },
    activityHistory: { type: [String], default: [] },
  },
  { timestamps: true }
);

taskSchema.plugin(toJsonPlugin);

export const Task = mongoose.model('Task', taskSchema);
