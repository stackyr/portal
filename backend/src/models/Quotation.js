import mongoose from 'mongoose';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const quotationItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, default: 'GENERAL' },
    quantity: { type: Number, default: 1, min: 0 },
    unitPrice: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const quotationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () =>
        `QT-${new Date().getFullYear()}-${Math.floor(110 + Math.random() * 889)}-${Math.random()
          .toString(36)
          .slice(2, 5)
          .toUpperCase()}`,
    },
    workspaceId: { type: String, ref: 'Workspace', default: null },
    projectTitle: { type: String, required: true, trim: true },
    clientName: { type: String, required: true, trim: true },
    clientEmail: { type: String, default: '', lowercase: true, trim: true },
    items: { type: [quotationItemSchema], default: [] },
    discountType: { type: String, enum: ['FLAT', 'PERCENT'], default: 'FLAT' },
    discountValue: { type: Number, default: 0, min: 0 },
    subtotal: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxPercent: { type: Number, default: 18, min: 0 },
    tax: { type: Number, default: 0, min: 0 },
    totalINR: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['PENDING_FOUNDER', 'APPROVED', 'REJECTED'],
      default: 'PENDING_FOUNDER',
      index: true,
    },
    approvedBy: { type: String, ref: 'User', default: null },
    approvedAt: { type: String, default: null },
    createdAt: { type: String, default: () => new Date().toISOString().slice(0, 10) },
  },
  { timestamps: { createdAt: 'systemCreatedAt', updatedAt: true } }
);

quotationSchema.plugin(toJsonPlugin);

export const Quotation = mongoose.model('Quotation', quotationSchema);
