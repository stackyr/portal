import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  MONGO_URI: z.string().optional().default(''),
  USE_IN_MEMORY_DB: z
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
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed.');
}

const raw = parsed.data;

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === 'production',
  isTest: raw.NODE_ENV === 'test',
  corsOrigins: raw.CORS_ORIGIN.split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  hasCloudinaryConfig: Boolean(
    raw.CLOUDINARY_URL ||
      (raw.CLOUDINARY_CLOUD_NAME && raw.CLOUDINARY_API_KEY && raw.CLOUDINARY_API_SECRET)
  ),
};
