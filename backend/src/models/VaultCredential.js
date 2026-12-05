import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const revealHistorySchema = new mongoose.Schema(
  {
    userId: { type: String, ref: 'User', required: true },
    at: { type: String, required: true },
    action: { type: String, default: 'REVEALED' },
  },
  { _id: false }
);

const vaultCredentialSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('vlt') },
    division: { type: String, enum: ['WEB', 'APPS'], required: true, index: true },
    workspaceId: { type: String, default: '' },
    label: { type: String, required: true, trim: true },
    provider: { type: String, required: true, trim: true },
    environment: { type: String, default: 'Production' },
    usernameOrKeyId: { type: String, default: '' },
    encryptedPreview: { type: String, required: true },
    encryptedPayload: {
      ciphertext: { type: String, required: true },
      iv: { type: String, required: true },
      authTag: { type: String, required: true },
    },
    requires2FA: { type: Boolean, default: true },
    lastRevealedAt: { type: String, default: null },
    revealHistory: { type: [revealHistorySchema], default: [] },
  },
  { timestamps: true }
);

vaultCredentialSchema.plugin(toJsonPlugin);

export const VaultCredential = mongoose.model('VaultCredential', vaultCredentialSchema);
