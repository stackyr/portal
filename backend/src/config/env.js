import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,https://portal.stackyr.bond'),
  MONGO_URI: z.string().optional().default(''),
  USE_IN_MEMORY_DB: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  STRICT_PROD_SECRETS: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  AUTO_SEED_ON_EMPTY: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('stackyr-dev-access-secret-change-in-production-64chars-min-2026'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('stackyr-dev-refresh-secret-change-in-production-64chars-min-2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('1d'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  VAULT_MASTER_KEY_HEX: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'VAULT_MASTER_KEY_HEX must be 64 hex characters (32 bytes)')
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  TOTP_ENCRYPTION_KEY_HEX: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'TOTP_ENCRYPTION_KEY_HEX must be 64 hex characters (32 bytes)')
    .default('abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789'),
  ALLOW_DEMO_TOTP: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().optional().default('stackyr'),
  CLOUDINARY_URL: z.string().optional().default(''),
  EMAIL_ENABLED: z
    .string()
    .optional()
    .default('true')
    .transform((v) => v !== 'false'),
  EMAIL_PROVIDER: z
    .enum(['AUTO_FREE', 'GMAIL_SMTP', 'BREVO_SMTP', 'MAILTRAP_SMTP', 'CUSTOM_SMTP', 'ETHEREAL_FREE'])
    .optional()
    .default('AUTO_FREE'),
  SMTP_HOST: z.string().optional().default(''),
  SMTP_PORT: z.coerce.number().int().positive().optional().default(587),
  SMTP_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional().default(''),
  SMTP_PASS: z.string().optional().default(''),
  SMTP_FROM_NAME: z.string().optional().default('STACKYR Master OS'),
  SMTP_FROM_EMAIL: z.string().optional().default('noreply@stackyr.io'),
  PORTAL_URL: z.string().optional().default('http://localhost:5173'),
  FOUNDER_NAME: z.string().optional().default('Aarav Mehta'),
  FOUNDER_EMAIL: z.string().email().optional().default('aarav@stackyr.io'),
  FOUNDER_PASSWORD: z.string().min(8).optional().default('password123'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed.');
}

const raw = parsed.data;

const defaultSecretWarnings = [];
if (raw.JWT_ACCESS_SECRET === 'stackyr-dev-access-secret-change-in-production-64chars-min-2026') {
  defaultSecretWarnings.push('JWT_ACCESS_SECRET');
}
if (raw.JWT_REFRESH_SECRET === 'stackyr-dev-refresh-secret-change-in-production-64chars-min-2026') {
  defaultSecretWarnings.push('JWT_REFRESH_SECRET');
}
if (raw.VAULT_MASTER_KEY_HEX === '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef') {
  defaultSecretWarnings.push('VAULT_MASTER_KEY_HEX');
}
if (raw.TOTP_ENCRYPTION_KEY_HEX === 'abcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789') {
  defaultSecretWarnings.push('TOTP_ENCRYPTION_KEY_HEX');
}

if (defaultSecretWarnings.length > 0 && (raw.NODE_ENV === 'production' || process.env.VERCEL === '1')) {
  const msg = `[STACKYR SECURITY WARNING] Fallback dev secret(s) active in production: ${defaultSecretWarnings.join(', ')}. Configure dedicated secrets in your production environment.`;
  if (raw.STRICT_PROD_SECRETS) {
    throw new Error(msg);
  }
  console.warn(msg);
}

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  isVercel: process.env.VERCEL === '1',
  corsOrigins: Array.from(
    new Set([
      ...raw.CORS_ORIGIN.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      raw.PORTAL_URL?.trim(),
      'https://portal.stackyr.bond',
    ].filter(Boolean))
  ),
  hasCloudinaryConfig: Boolean(
    raw.CLOUDINARY_URL ||
      (raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET)
  ),
};
