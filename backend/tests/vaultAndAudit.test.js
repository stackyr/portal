import { authenticator } from 'otplib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog } from '../src/models/AuditLog.js';
import { INITIAL_USERS } from '../src/seeds/seedData.js';
import { loginAs, setupTestDb, teardownTestDb } from './setup.js';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('AES-256-GCM Credential Vault & Append-Only Audit Logs', () => {
  it('blocks non-FOUNDER roles from Vault access and never returns secrets in list endpoints', async () => {
    const admin = await loginAs('vikram@stackyr.io');
    const payout = await loginAs('riya@stackyr.io');
    const hr = await loginAs('neha@stackyr.io');

    for (const agent of [admin, payout, hr]) {
      const r = await agent.get('/api/v1/vault');
      expect(r.status).toBe(403);
    }

    const founder = await loginAs('aarav@stackyr.io');
    const listRes = await founder.get('/api/v1/vault');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(3);
    listRes.body.data.forEach((entry) => {
      expect(entry.secretValue).toBeUndefined();
      expect(entry.encryptedPayload).toBeUndefined();
      expect(entry.encryptedPreview).toMatch(/^•+/);
    });
  });

  it('encrypts secrets with AES-256-GCM and decrypts only after valid 6-digit TOTP verification', async () => {
    const founder = await loginAs('aarav@stackyr.io');
    const secretPlaintext = 'sk_live_STACKYR_SUPER_SECRET_9988';

    const addRes = await founder.post('/api/v1/vault').send({
      division: 'WEB',
      workspaceId: 'ws_web_1',
      label: 'Stripe Live Secret Key',
      provider: 'Stripe',
      environment: 'Production',
      usernameOrKeyId: 'acct_stackyr',
      secretValue: secretPlaintext,
    });
    expect(addRes.status).toBe(201);
    expect(addRes.body.data.secretValue).toBeUndefined();
    expect(addRes.body.data.encryptedPayload).toBeUndefined();

    const vaultId = addRes.body.data.id;

    // Bad TOTP rejected
    const badReveal = await founder
      .post(`/api/v1/vault/${vaultId}/reveal`)
      .send({ totpCode: '000000' });
    expect(badReveal.status).toBe(401);

    // Valid TOTP decrypts secret
    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const totpCode = authenticator.generate(founderSeed.totpSecret);
    const okReveal = await founder
      .post(`/api/v1/vault/${vaultId}/reveal`)
      .send({ totpCode });
    expect(okReveal.status).toBe(200);
    expect(okReveal.body.data.secretValue).toBe(secretPlaintext);

    // Verify AuditLog captured the reveal WITHOUT logging secret plaintext
    const logsRes = await founder.get('/api/v1/audit-logs?action=VAULT_SECRET_REVEALED');
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data[0].resourceId).toBe(vaultId);
    expect(logsRes.body.data[0].metadata).not.toContain(secretPlaintext);
  });

  it('enforces append-only AuditLog immutability via HTTP and ORM', async () => {
    const founder = await loginAs('aarav@stackyr.io');
    const delHttp = await founder.delete('/api/v1/audit-logs/aud_1');
    expect(delHttp.status).toBe(404);

    await expect(AuditLog.deleteOne({ _id: 'aud_1' })).rejects.toThrow(/append-only/i);
    await expect(
      AuditLog.updateOne({ _id: 'aud_1' }, { $set: { action: 'TAMPERED' } })
    ).rejects.toThrow(/append-only/i);
  });
});
