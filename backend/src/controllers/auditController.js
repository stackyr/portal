import { AuditLog } from '../models/index.js';
import { asyncHandler } from '../utils/uid.js';

export const listAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const filter = {};
  if (req.query.action) filter.action = req.query.action;
  if (req.query.resourceType) filter.resourceType = req.query.resourceType;
  if (req.query.userId) filter.userId = req.query.userId;

  const [rows, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AuditLog.countDocuments(filter),
  ]);

  return res.json({
    data: rows.map((r) => r.toJSON()),
    meta: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});
