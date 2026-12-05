import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getStorageDriver } from '../src/config/storage.js';
import { loginAs, setupTestDb, teardownTestDb } from './setup.js';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Media Uploads & Storage Driver (Cloudinary / Fallback)', () => {
  it('uploads employee avatar image, blocks non-image uploads, and enforces self/HR/Founder permissions', async () => {
    const staff = await loginAs('ananya@stackyr.io');
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    // Staff can upload own avatar
    const okRes = await staff
      .post('/api/v1/employees/usr_staff_web/avatar')
      .attach('avatar', pngHeader, { filename: 'avatar.png', contentType: 'image/png' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.profileImage).toBeTruthy();

    // Reject non-image MIME
    const badMime = await staff
      .post('/api/v1/employees/usr_staff_web/avatar')
      .attach('avatar', Buffer.from('plain text'), { filename: 'note.txt', contentType: 'text/plain' });
    expect(badMime.status).toBe(400);

    // Staff cannot upload another user's avatar
    const forbidden = await staff
      .post('/api/v1/employees/usr_staff_web2/avatar')
      .attach('avatar', pngHeader, { filename: 'avatar.png', contentType: 'image/png' });
    expect(forbidden.status).toBe(403);
  });

  it('restricts company logo upload to FOUNDER and persists uploaded URL', async () => {
    const admin = await loginAs('vikram@stackyr.io');
    const founder = await loginAs('aarav@stackyr.io');
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    const deny = await admin
      .post('/api/v1/company/logo')
      .attach('logo', pngHeader, { filename: 'logo.png', contentType: 'image/png' });
    expect(deny.status).toBe(403);

    const ok = await founder
      .post('/api/v1/company/logo')
      .attach('logo', pngHeader, { filename: 'logo.png', contentType: 'image/png' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.companyLogo).toBeTruthy();

    const health = await founder.get('/api/v1/health');
    expect(health.body.data.storageDriver).toBe(getStorageDriver());
  });

  it('uploads versioned client documents with file metadata', async () => {
    const webAdmin = await loginAs('vikram@stackyr.io');
    const pdfBytes = Buffer.from('%PDF-1.4\n%STACKYR TEST DOC');

    const created = await webAdmin
      .post('/api/v1/web/documents')
      .field('workspaceId', 'ws_web_1')
      .field('title', 'Architecture Security Spec')
      .field('documentType', 'SRS')
      .attach('file', pdfBytes, { filename: 'spec-v1.pdf', contentType: 'application/pdf' });

    expect(created.status).toBe(201);
    expect(created.body.data.versions[0].fileUrl).toBeTruthy();
    expect(created.body.data.versions[0].storageKey).toBeTruthy();
  });
});
