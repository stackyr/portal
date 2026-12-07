import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const userSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('usr') },
    employeeId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ['FOUNDER', 'PAYOUT', 'HR', 'ADMIN', 'STAFF'],
      default: 'STAFF',
      index: true,
    },
    division: {
      type: String,
      enum: ['WEB', 'APPS', 'ALL'],
      default: 'WEB',
    },
    assignedDivisions: { type: [String], default: ['WEB'] },
    designation: { type: String, default: 'Developer' },
    baseSalary: { type: Number, default: 60000, min: 0 },
    status: {
      type: String,
      enum: ['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'SUSPENDED'],
      default: 'ACTIVE',
    },
    twoFactorEnabled: { type: Boolean, default: false },
    needsPasswordSetup: { type: Boolean, default: false },
    totpSecretEncrypted: { type: String, default: '' },
    joinedAt: { type: String, default: () => new Date().toISOString().slice(0, 10) },
    phone: { type: String, default: '' },
    avatarColor: { type: String, default: '#22D3EE' },
    profileImage: { type: String, default: '' },
    permissions: { type: [String], default: [] },
    themePrefs: { type: mongoose.Schema.Types.Mixed, default: {} },
    tokenVersion: { type: Number, default: 0 },
    passwordResetTokenHash: { type: String, default: '' },
    passwordResetExpiresAt: { type: Date, default: null },
    passwordResetAttempts: { type: Number, default: 0 },
    passwordChangeCodeHash: { type: String, default: '' },
    passwordChangeCodeExpiresAt: { type: Date, default: null },
    passwordChangeAttempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

userSchema.plugin(toJsonPlugin);

export const User = mongoose.model('User', userSchema);
