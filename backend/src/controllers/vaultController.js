import { ApiError } from '../middleware/errorHandler.js';
import { User, VaultCredential } from '../models/index.js';
import { appendAudit } from '../services/auditService.js';
import { pushNotification } from '../services/notificationService.js';
import {
  decryptVaultSecret,
  encryptVaultSecret,
  maskSecretPreview,
  verifyUserTotp,
} from '../services/vaultCryptoService.js';
import { asyncHandler, uid } from '../utils/uid.js';

export const listVaultMetadata = asyncHandler(async (req, res) => {
  const divisionFilter = req.query.division;
  const filter =
    divisionFilter && divisionFilter !== 'ALL' ? { division: divisionFilter } : {};
  const docs = await VaultCredential.find(filter).sort({ createdAt: -1 });
  return res.json({ data: docs.map((d) => d.toJSON()) });
});

export const addVaultEntry = asyncHandler(async (req, res) => {
  const { division = 'WEB', workspaceId = '', label, provider, environment = 'Production', usernameOrKeyId = '', secretValue } =
    req.body;

  const entry = await VaultCredential.create({
    _id: uid('vlt'),
    division,
    workspaceId,
    label,
    provider,
    environment,
    usernameOrKeyId,
    encryptedPreview: maskSecretPreview(secretValue),
    encryptedPayload: encryptVaultSecret(secretValue),
    requires2FA: true,
    lastRevealedAt: null,
    revealHistory: [],
  });

  await appendAudit({
    actor: req.user,
    action: 'VAULT_ENTRY_ENCRYPTED',
    resourceType: 'CredentialVault',
    resourceId: entry.id,
    metadata: `Stored AES-256-GCM encrypted entry "${entry.label}"`,
    req,
  });

  return res.status(201).json({
    data: entry.toJSON(),
    message: 'Encrypted credential added to vault.',
  });
});

export const revealVaultSecret = asyncHandler(async (req, res) => {
  const { totpCode } = req.body;
  const userDoc = await User.findById(req.user.id);

  if (!verifyUserTotp({ userDoc, code: totpCode })) {
    await appendAudit({
      actor: req.user,
      action: 'VAULT_REVEAL_DENIED',
      resourceType: 'CredentialVault',
      resourceId: req.params.id,
      metadata: 'Invalid 6-digit TOTP 2FA verification code attempted on vault reveal',
      req,
    });
    await pushNotification({
      recipientRoles: ['FOUNDER'],
      recipientUserIds: [req.user.id],
      division: 'ALL',
      category: 'STATUS',
      type: 'VAULT_REVEAL_DENIED',
      title: 'Security Alert: Failed Vault Unlock Attempt',
      message: `${req.user.name} (${req.user.role}) entered an invalid 2FA code while attempting to unlock a vault credential.`,
      link: '/audit-logs',
      emailPriority: 'CRITICAL',
    });
    throw new ApiError(401, 'Invalid 6-digit TOTP 2FA verification code.');
  }

  const item = await VaultCredential.findById(req.params.id);
  if (!item) throw new ApiError(404, 'Vault entry not found.');

  const secretValue = decryptVaultSecret(item.encryptedPayload);
  const now = new Date().toISOString();

  item.lastRevealedAt = now;
  item.revealHistory.unshift({ userId: req.user.id, at: now, action: 'REVEALED' });
  await item.save();

  await appendAudit({
    actor: req.user,
    action: 'VAULT_SECRET_REVEALED',
    resourceType: 'CredentialVault',
    resourceId: item.id,
    metadata: `2FA verified secret reveal for "${item.label}" (value masked in log)`,
    req,
  });

  await pushNotification({
    recipientRoles: ['FOUNDER'],
    recipientUserIds: [req.user.id],
    division: item.division || 'ALL',
    category: 'STATUS',
    type: 'VAULT_SECRET_REVEALED',
    title: 'Vault Credential Decrypted',
    message: `${req.user.name} decrypted "${item.label}" (${item.provider} • ${item.environment}) after TOTP 2FA verification.`,
    link: item.division === 'APPS' ? '/apps/vault' : '/web/vault',
    emailPriority: 'HIGH',
  });

  return res.json({ data: { id: item.id, secretValue } });
});

export const deleteVaultEntry = asyncHandler(async (req, res) => {
  const target = await VaultCredential.findById(req.params.id);
  if (!target) throw new ApiError(404, 'Vault entry not found.');

  await VaultCredential.deleteOne({ _id: target.id });

  await appendAudit({
    actor: req.user,
    action: 'VAULT_ENTRY_DELETED',
    resourceType: 'CredentialVault',
    resourceId: target.id,
    metadata: `Securely purged "${target.label}"`,
    req,
  });

  return res.json({ data: { id: target.id }, message: 'Vault entry deleted.' });
});
