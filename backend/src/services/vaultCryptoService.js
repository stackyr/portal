import crypto from 'node:crypto';
import { authenticator } from 'otplib';
import { env } from '../config/env.js';

authenticator.options = { window: 1 };

const ALGO = 'aes-256-gcm';

function getKeyBuffer(rawKey) {
  const clean = String(rawKey || '').trim();
  if (/^[0-9a-fA-F]{64}$/.test(clean)) {
    return Buffer.from(clean, 'hex');
  }
  return crypto.createHash('sha256').update(clean, 'utf8').digest();
}

function encryptWithKey(plaintext, keyHex) {
  const iv = crypto.randomBytes(12);
  const key = getKeyBuffer(keyHex);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
  };
}

function decryptWithKey(payload, keyHex) {
  const key = getKeyBuffer(keyHex);
  const iv = Buffer.from(payload.iv, 'base64');
  const authTag = Buffer.from(payload.authTag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptVaultSecret(plaintext) {
  return encryptWithKey(plaintext, env.VAULT_MASTER_KEY_HEX);
}

export function decryptVaultSecret(encryptedPayload) {
  return decryptWithKey(encryptedPayload, env.VAULT_MASTER_KEY_HEX);
}

export function maskSecretPreview(plaintext) {
  const str = String(plaintext || 'sec');
  const suffix = str.length >= 4 ? str.slice(-4) : str;
  return `•••••••••••••••${suffix}`;
}

export function encryptTotpSecret(secret) {
  if (!secret) return '';
  const { iv, authTag, ciphertext } = encryptWithKey(secret, env.TOTP_ENCRYPTION_KEY_HEX);
  return `${iv}:${authTag}:${ciphertext}`;
}

export function decryptTotpSecret(packed) {
  if (!packed) return '';
  const [iv, authTag, ciphertext] = String(packed).split(':');
  if (!iv || !authTag || !ciphertext) return '';
  return decryptWithKey({ iv, authTag, ciphertext }, env.TOTP_ENCRYPTION_KEY_HEX);
}

export function encryptSettingSecret(secret) {
  if (!secret) return '';
  const { iv, authTag, ciphertext } = encryptWithKey(secret, env.VAULT_MASTER_KEY_HEX);
  return `${iv}:${authTag}:${ciphertext}`;
}

export function decryptSettingSecret(packed) {
  if (!packed) return '';
  const [iv, authTag, ciphertext] = String(packed).split(':');
  if (!iv || !authTag || !ciphertext) return '';
  return decryptWithKey({ iv, authTag, ciphertext }, env.VAULT_MASTER_KEY_HEX);
}

export function generateTotpSecret() {
  return authenticator.generateSecret();
}

export function verifyUserTotp({ userDoc, code }) {
  const cleanCode = String(code || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return false;
  }
  if (env.ALLOW_DEMO_TOTP && !env.isProd && cleanCode === '123456') {
    return true;
  }
  if (!userDoc?.totpSecretEncrypted) {
    return false;
  }
  try {
    const secret = decryptTotpSecret(userDoc.totpSecretEncrypted);
    if (!secret) return false;
    return authenticator.check(cleanCode, secret);
  } catch {
    return false;
  }
}
