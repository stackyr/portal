import { AuditLog } from '../models/AuditLog.js';
import { uid } from '../utils/uid.js';

function sanitizeMetadata(text = '') {
  return String(text)
    .replace(/mongodb(\+srv)?:\/\/[^\s]+/gi, '[REDACTED_MONGO_URI]')
    .replace(/(password|secret|token|keypass|storepass)\s*[:=]\s*[^\s|]+/gi, '$1=[REDACTED]');
}

export async function appendAudit({
  actor = null,
  action,
  resourceType,
  resourceId = '',
  metadata = '',
  req = null,
}) {
  const ipAddress =
    req?.headers?.['x-forwarded-for']?.split(',')[0]?.trim() ||
    req?.ip ||
    '127.0.0.1';
  const userAgent = String(req?.headers?.['user-agent'] || 'STACKYR-API/1.0').slice(0, 80);

  const entry = await AuditLog.create({
    _id: uid('aud'),
    userId: actor?.id || actor?._id || 'system',
    actorName: actor?.name || 'System',
    action,
    resourceType,
    resourceId: String(resourceId || ''),
    ipAddress,
    userAgent,
    timestamp: new Date().toISOString(),
    metadata: sanitizeMetadata(metadata),
  });

  return entry.toJSON();
}
