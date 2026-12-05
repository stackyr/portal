import mongoose from 'mongoose';
import { uid } from '../utils/uid.js';
import { toJsonPlugin } from './plugins/toJsonPlugin.js';

const attendanceSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uid('att') },
    userId: { type: String, ref: 'User', required: true },
    date: { type: String, required: true },
    checkIn: { type: String, default: null },
    checkOut: { type: String, default: null },
    status: {
      type: String,
      enum: ['PRESENT', 'ON_LEAVE', 'ABSENT'],
      default: 'PRESENT',
    },
    hours: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

attendanceSchema.index({ userId: 1, date: 1 }, { unique: true });

attendanceSchema.plugin(toJsonPlugin);

export const Attendance = mongoose.model('Attendance', attendanceSchema);
