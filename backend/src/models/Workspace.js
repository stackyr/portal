import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const workspaceSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('ws') },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    division: { type: String, enum: ['WEB', 'APPS'], required: true, index: true },
    workspaceType: { type: String, enum: ['CLIENT_WEB', 'APP_SQUAD'], default: 'CLIENT_WEB' },
    clientOrAppInfo: { type: String, default: '' },
    stage: {
      type: String,
      enum: [
        'REQUIREMENT_INTAKE',
        'PLANNING',
        'ACTIVE_DEVELOPMENT',
        'DEVELOPMENT',
        'QA_REVIEW',
        'CLOSED_TESTING',
        'LIVE',
        'COMPLETED',
      ],
      default: 'ACTIVE_DEVELOPMENT',
    },
    teamLeaderId: { type: String, ref: 'User', required: true },
    memberIds: { type: [{ type: String, ref: 'User' }], default: [], index: true },
    roleAssignments: { type: mongoose.Schema.Types.Mixed, default: {} },
    startDate: { type: String, default: () => new Date().toISOString().slice(0, 10) },
    deadline: { type: String, default: '' },
    progressPercent: { type: Number, default: 0, min: 0, max: 100 },
    status: {
      type: String,
      enum: ['DRAFT', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED'],
      default: 'IN_PROGRESS',
    },
  },
  { timestamps: true }
);

workspaceSchema.plugin(toJsonPlugin);

export const Workspace = mongoose.model('Workspace', workspaceSchema);
