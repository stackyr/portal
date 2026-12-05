import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { ApiError } from '../middleware/errorHandler.js';
import { env } from './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_UPLOAD_DIR = env.isVercel
  ? path.join(os.tmpdir(), 'stackyr-uploads')
  : path.resolve(__dirname, '../../uploads');
const memoryFiles = new Map();

function useCloudinary() {
  return env.hasCloudinaryConfig && process.env.NODE_ENV !== 'test';
}

if (useCloudinary()) {
  if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
    cloudinary.config({
      cloud_name: env.CLOUDINARY_CLOUD_NAME,
      api_key: env.CLOUDINARY_API_KEY,
      api_secret: env.CLOUDINARY_API_SECRET,
      secure: true,
    });
  } else {
    cloudinary.config({ secure: true });
  }
}

export function getStorageDriver() {
  return useCloudinary() ? 'cloudinary' : 'local';
}

function sanitizeKey(key) {
  return String(key || '')
    .replace(/\\/g, '/')
    .replace(/\.\.+/g, '')
    .replace(/^\/+/, '');
}

function resolveResourceType(contentType = '', key = '') {
  if (contentType.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(key)) {
    return 'image';
  }
  return 'raw';
}

export async function uploadObject({
  key,
  buffer,
  contentType = 'application/octet-stream',
  resourceType = null,
}) {
  const safeKey = sanitizeKey(key);
  const resolvedType = resourceType || resolveResourceType(contentType, safeKey);

  if (useCloudinary()) {
    const folderPrefix = env.CLOUDINARY_FOLDER ? `${env.CLOUDINARY_FOLDER.replace(/\/+$/, '')}/` : '';
    const publicId =
      resolvedType === 'image'
        ? `${folderPrefix}${safeKey.replace(/\.[^/.]+$/, '')}`
        : `${folderPrefix}${safeKey}`;

    const result = await new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId,
          resource_type: resolvedType,
          overwrite: true,
        },
        (err, res) => {
          if (err) {
            return reject(
              new ApiError(502, `Cloudinary upload failed: ${err.message || 'Authentication/storage error'}`)
            );
          }
          return resolve(res);
        }
      );
      Readable.from(buffer).pipe(uploadStream);
    });

    return {
      key: result.public_id,
      url: result.secure_url,
      resourceType: result.resource_type,
      driver: 'cloudinary',
    };
  }

  if (env.isTest) {
    memoryFiles.set(safeKey, { buffer: Buffer.from(buffer), contentType });
  } else {
    const targetPath = path.join(LOCAL_UPLOAD_DIR, safeKey);
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, buffer);
  }

  return {
    key: safeKey,
    url: `/api/v1/storage/${encodeURIComponent(safeKey)}`,
    resourceType: resolvedType,
    driver: 'local',
  };
}

export async function getObjectBuffer(key, { url = '', resourceType = 'raw' } = {}) {
  const safeKey = sanitizeKey(key);

  if (useCloudinary()) {
    const fetchUrl =
      url && /^https?:\/\//i.test(url)
        ? url
        : cloudinary.url(safeKey, { resource_type: resourceType, secure: true });
    let response = await fetch(fetchUrl);
    if (!response.ok) {
      // Cloudinary blocks unsigned raw ZIP/PDF CDN fetches unless fetched via signed private_download_url
      const extMatch = safeKey.match(/\.([a-z0-9]+)$/i);
      const format = extMatch ? extMatch[1].toLowerCase() : '';
      const signedDownloadUrl = cloudinary.utils.private_download_url(safeKey, format, {
        resource_type: resourceType,
        type: 'upload',
      });
      response = await fetch(signedDownloadUrl);
    }
    if (!response.ok) {
      throw new ApiError(502, `Failed to fetch Cloudinary asset (${response.status})`);
    }
    const arrayBuffer = await response.arrayBuffer();
    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: response.headers.get('content-type') || 'application/octet-stream',
    };
  }

  if (env.isTest && memoryFiles.has(safeKey)) {
    return memoryFiles.get(safeKey);
  }

  const targetPath = path.join(LOCAL_UPLOAD_DIR, safeKey);
  const buffer = await fs.readFile(targetPath);
  return { buffer, contentType: 'application/octet-stream' };
}

export async function getDownloadUrl(key, { resourceType = 'raw' } = {}) {
  const safeKey = sanitizeKey(key);
  if (useCloudinary()) {
    return cloudinary.url(safeKey, { resource_type: resourceType, secure: true });
  }
  return `/api/v1/storage/${encodeURIComponent(safeKey)}`;
}

export async function deleteObject(key, resourceType = 'raw') {
  const safeKey = sanitizeKey(key);
  if (!safeKey) return;

  if (useCloudinary()) {
    await cloudinary.uploader.destroy(safeKey, { resource_type: resourceType });
    return;
  }
  if (env.isTest) {
    memoryFiles.delete(safeKey);
    return;
  }
  const targetPath = path.join(LOCAL_UPLOAD_DIR, safeKey);
  await fs.rm(targetPath, { force: true }).catch(() => {});
}
