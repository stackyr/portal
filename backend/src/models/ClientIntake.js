import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const clientIntakeSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('int') },
    clientName: { type: String, required: true, trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    phone: { type: String, default: '' },
    businessCategory: { type: String, default: '' },
    requirements: { type: String, required: true },
    referenceWebsites: { type: String, default: '' },
    features: { type: [String], default: [] },
    deadline: { type: String, default: '' },
    budgetRange: { type: String, default: '' },
    linkedWorkspaceId: { type: String, ref: 'Workspace', default: null },
    createdAt: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  },
  { timestamps: { createdAt: 'systemCreatedAt', updatedAt: true } }
);

clientIntakeSchema.plugin(toJsonPlugin);

export const ClientIntake = mongoose.model('ClientIntake', clientIntakeSchema);
