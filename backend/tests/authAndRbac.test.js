import { authenticator } from 'otplib';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INITIAL_USERS } from '../src/seeds/seedData.js';
import { app, loginAs, setupTestDb, teardownTestDb } from './setup.js';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Auth, 2FA, RBAC & Data Privacy', () => {
  it('exposes health & sanitized public config without leaking user data', async () => {
    const health = await request(app).get('/api/v1/health');
    expect(health.status).toBe(200);
    expect(health.body.data.dbState).toBe('connected');

    const pub = await request(app).get('/api/v1/company/public-config');
    expect(pub.status).toBe(200);
    expect(pub.body.data.companyName).toBe('STACKYR Technologies Pvt. Ltd.');
    expect(pub.body.data.defaultThemeConfig.themeId).toBe('cosmic-glass');
    expect(pub.body.data.users).toBeUndefined();
  });

  it('requires real TOTP or dev code for FOUNDER 2FA and sets HttpOnly cookies', async () => {
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: 'aarav@stackyr.io',
      password: 'password123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.requires2FA).toBe(true);

    // Reject invalid 6-digit code
    const bad2fa = await agent.post('/api/v1/auth/2fa/verify').send({ code: '000000' });
    expect(bad2fa.status).toBe(401);

    // Verify genuine cryptographic TOTP generated from Founder's seeded secret
    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const liveTotp = authenticator.generate(founderSeed.totpSecret);
    const ok2fa = await agent.post('/api/v1/auth/2fa/verify').send({ code: liveTotp });
    expect(ok2fa.status).toBe(200);
    expect(ok2fa.body.data.user.role).toBe('FOUNDER');
    expect(ok2fa.body.data.user.passwordHash).toBeUndefined();
    expect(ok2fa.body.data.user.totpSecretEncrypted).toBeUndefined();

    const setCookieHeader = ok2fa.headers['set-cookie']?.join(';') || '';
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('stackyr_access_token=');

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('aarav@stackyr.io');
  });

  it('enforces employee directory isolation & salary masking for STAFF vs HR/PAYOUT/FOUNDER', async () => {
    const webStaff = await loginAs('ananya@stackyr.io');
    const dirRes = await webStaff.get('/api/v1/employees');
    expect(dirRes.status).toBe(200);

    const visibleIds = dirRes.body.data.map((u) => u.id);
    // Ananya can see self, Founder, HR, and Web workspace squadmates
    expect(visibleIds).toContain('usr_staff_web');
    expect(visibleIds).toContain('usr_founder');
    expect(visibleIds).toContain('usr_hr');
    expect(visibleIds).toContain('usr_staff_web2');
    // Unrelated Apps staff must be excluded
    expect(visibleIds).not.toContain('usr_staff_apps2');

    // Salary masked for peer, visible for self
    const peer = dirRes.body.data.find((u) => u.id === 'usr_staff_web2');
    const self = dirRes.body.data.find((u) => u.id === 'usr_staff_web');
    expect(peer.baseSalary).toBeNull();
    expect(self.baseSalary).toBe(88000);

    // Direct profile fetch of unrelated Apps staff blocked with 403
    const forbiddenProfile = await webStaff.get('/api/v1/employees/usr_staff_apps2');
    expect(forbiddenProfile.status).toBe(403);

    // Attendance scoped to own records only
    const attRes = await webStaff.get('/api/v1/attendance');
    expect(attRes.status).toBe(200);
    expect(attRes.body.data.every((a) => a.userId === 'usr_staff_web')).toBe(true);

    // PAYOUT can view salaries
    const payoutAgent = await loginAs('riya@stackyr.io');
    const payoutDir = await payoutAgent.get('/api/v1/employees');
    expect(payoutDir.body.data.find((u) => u.id === 'usr_staff_apps2').baseSalary).toBe(72000);
  });

  it('restricts role changes exclusively to FOUNDER and salary edits to HR/FOUNDER', async () => {
    const hrAgent = await loginAs('neha@stackyr.io');
    const adminAgent = await loginAs('vikram@stackyr.io');

    // HR cannot escalate roles
    const hrRoleTry = await hrAgent
      .patch('/api/v1/employees/usr_staff_web')
      .send({ role: 'ADMIN' });
    expect(hrRoleTry.status).toBe(403);

    // Admin cannot alter salaries
    const adminSalTry = await adminAgent
      .patch('/api/v1/employees/usr_staff_web')
      .send({ baseSalary: 199000 });
    expect(adminSalTry.status).toBe(403);
  });

  it('hydrates scoped state via /bootstrap/state cleanly', async () => {
    const appsStaff = await loginAs('meera@stackyr.io');
    const boot = await appsStaff.get('/api/v1/bootstrap/state');
    expect(boot.status).toBe(200);
    expect(boot.body.data.clientIntakes).toEqual([]); // STAFF APPS cannot view WEB intakes
    expect(boot.body.data.vaultCredentials).toEqual([]); // Vault locked
    expect(boot.body.data.apps.length).toBeGreaterThanOrEqual(2);
  });

  it('publishes Founder default theme (including customThemeData) to all devices with no-store cache header', async () => {
    const founder = await loginAs('aarav@stackyr.io');
    const customThemeData = {
      id: 'custom_founder_gold',
      name: 'Founder Gold Glass',
      category: 'CUSTOM',
      mode: 'dark',
      appBackground: '#0A0904',
      accentPrimary: '#F59E0B',
      textPrimary: '#FEFCE8',
    };

    const pubRes = await founder.put('/api/v1/company/default-theme').send({
      themeId: customThemeData.id,
      customThemeData,
      appearanceMode: 'dark',
      sidebarTheme: 'match',
    });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.publishedAt).toBeTruthy();

    const anonPublic = await request(app).get('/api/v1/company/public-config');
    expect(anonPublic.status).toBe(200);
    expect(anonPublic.headers['cache-control']).toContain('no-store');
    expect(anonPublic.body.data.defaultThemeConfig.themeId).toBe('custom_founder_gold');
    expect(anonPublic.body.data.defaultThemeConfig.customThemeData.name).toBe('Founder Gold Glass');
  });
});
