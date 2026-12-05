import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getStorageDriver } from '../src/config/storage.js';
import { app, loginAs, setupTestDb, teardownTestDb } from './setup.js';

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

    // Staff can save profile with base64 data:image profileImage (>2000 chars) & phone
    const longDataUri = `data:image/jpeg;base64,${'A'.repeat(3200)}`;
    const patchAvatarRes = await staff
      .patch('/api/v1/employees/usr_staff_web')
      .send({ phone: '+91 86498 14067', profileImage: longDataUri });
    expect(patchAvatarRes.status).toBe(200);
    expect(patchAvatarRes.body.data.phone).toBe('+91 86498 14067');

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

    const manifestRes = await request(app).get('/api/v1/company/manifest.webmanifest');
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.headers['content-type']).toContain('application/manifest+json');
    expect(manifestRes.body.icons[0].src).toMatch(/^\/api\/v1\/company\/app-icon\/192\?v=/);

    const icon192 = await request(app).get('/api/v1/company/app-icon/192');
    expect(icon192.status).toBe(200);
    expect(icon192.headers['content-type']).toContain('image/png');
    expect(Buffer.from(icon192.body).subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));

    const iconFavicon = await request(app).get('/api/v1/company/app-icon/favicon');
    expect(iconFavicon.status).toBe(200);
    expect(iconFavicon.headers['content-type']).toContain('image/png');

    const badSize = await request(app).get('/api/v1/company/app-icon/999');
    expect(badSize.status).toBe(400);

    // Resetting companyLogo restores default SVG/PNG fallback icons
    const resetRes = await founder
      .put('/api/v1/company/settings')
      .send({ companyLogo: '' });
    expect(resetRes.status).toBe(200);

    const defaultManifest = await request(app).get('/api/v1/company/manifest.webmanifest');
    expect(defaultManifest.status).toBe(200);
    expect(defaultManifest.body.icons[0].src).toBe('/icons/icon-192.png');

    const defaultRedirect = await request(app).get('/api/v1/company/app-icon/favicon');
    expect(defaultRedirect.status).toBe(302);
    expect(defaultRedirect.headers.location).toBe('/favicon.svg');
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
