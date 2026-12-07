import { authenticator } from 'otplib';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  App,
  AuditLog,
  CompanySettings,
  EmailLog,
  LeaveRequest,
  Notification,
  Payroll,
  Task,
  User,
  VaultCredential,
  Workspace,
} from '../src/models/index.js';
import { INITIAL_USERS } from '../src/seeds/seedData.js';
import { seedDatabase } from '../src/seeds/seedDatabase.js';
import { clearTestEmailOutbox, getTestEmailOutbox } from '../src/services/emailService.js';
import { app, loginAs, setupTestDb, teardownTestDb } from './setup.js';

beforeAll(async () => {
  await setupTestDb('demo');
});

afterAll(async () => {
  await teardownTestDb();
});

beforeEach(() => {
  clearTestEmailOutbox();
});

describe('Security Hardening, Email Notification Hub & Password OTP + 2FA Suite', () => {
  it('supports clean Founder-only fresh seed removing all operational/demo records', async () => {
    const res = await seedDatabase({ force: true, mode: 'fresh' });
    expect(res.seeded).toBe(true);
    expect(res.mode).toBe('fresh');
    expect(res.users).toBe(1);

    const [
      userCount,
      wsCount,
      taskCount,
      payrollCount,
      vaultCount,
      appCount,
      ntfCount,
      emailCount,
      settingsCount,
      founder,
    ] = await Promise.all([
      User.countDocuments(),
      Workspace.countDocuments(),
      Task.countDocuments(),
      Payroll.countDocuments(),
      VaultCredential.countDocuments(),
      App.countDocuments(),
      Notification.countDocuments(),
      EmailLog.countDocuments(),
      CompanySettings.countDocuments(),
      User.findOne(),
    ]);

    expect(userCount).toBe(1);
    expect(founder.role).toBe('FOUNDER');
    expect(founder.twoFactorEnabled).toBe(true);
    expect(wsCount).toBe(0);
    expect(taskCount).toBe(0);
    expect(payrollCount).toBe(0);
    expect(vaultCount).toBe(0);
    expect(appCount).toBe(0);
    expect(ntfCount).toBe(0);
    expect(emailCount).toBe(0);
    expect(settingsCount).toBe(1);

    // Founder can immediately authenticate and complete cryptographic TOTP 2FA on fresh DB
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/v1/auth/login').send({
      email: founder.email,
      password: 'password123',
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.data.requires2FA).toBe(true);

    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const ok2fa = await agent.post('/api/v1/auth/2fa/verify').send({
      code: authenticator.generate(founderSeed.totpSecret),
    });
    expect(ok2fa.status).toBe(200);

    // Restore demo seed for remaining integration assertions
    await seedDatabase({ force: true, mode: 'demo' });
  });

  it('requires valid Email OTP + mandatory TOTP 2FA when 2FA is active and revokes old sessions', async () => {
    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const sessionA = await loginAs(
      'aarav@stackyr.io',
      'password123',
      authenticator.generate(founderSeed.totpSecret)
    );
    const sessionB = await loginAs(
      'aarav@stackyr.io',
      'password123',
      authenticator.generate(founderSeed.totpSecret)
    );

    // 1. Reject incorrect current password
    const wrongCur = await sessionA
      .post('/api/v1/auth/password-change/request-code')
      .send({ currentPassword: 'wrong-password' });
    expect(wrongCur.status).toBe(401);

    // 2. Request Email OTP with valid current password (OTP must NEVER leak in HTTP response)
    const reqOtp = await sessionA
      .post('/api/v1/auth/password-change/request-code')
      .send({ currentPassword: 'password123' });
    expect(reqOtp.status).toBe(200);
    expect(reqOtp.body.data.sent).toBe(true);
    expect(reqOtp.body.data.requires2FA).toBe(true);
    expect(reqOtp.body.data.otpCode).toBeUndefined();

    const otpEmail = getTestEmailOutbox().find((m) => m.subject.includes('Password Change'));
    expect(otpEmail).toBeTruthy();
    expect(otpEmail.otpCode).toMatch(/^\d{6}$/);

    // 3. Wrong Email OTP fails (401)
    const badOtp = await sessionA.post('/api/v1/auth/password-change/confirm').send({
      emailCode: '000000',
      newPassword: 'NewStrongPassword!9',
      twoFactorCode: authenticator.generate(founderSeed.totpSecret),
    });
    expect(badOtp.status).toBe(401);

    // 4. Valid Email OTP without valid TOTP 2FA fails (401) because Founder has 2FA enabled
    const missing2fa = await sessionA.post('/api/v1/auth/password-change/confirm').send({
      emailCode: otpEmail.otpCode,
      newPassword: 'NewStrongPassword!9',
      twoFactorCode: '000000',
    });
    expect(missing2fa.status).toBe(401);

    // 5. Valid Email OTP + real TOTP succeeds, rotates password, keeps sessionA valid & revokes sessionB
    const okConfirm = await sessionA.post('/api/v1/auth/password-change/confirm').send({
      emailCode: otpEmail.otpCode,
      newPassword: 'NewStrongPassword!9',
      twoFactorCode: authenticator.generate(founderSeed.totpSecret),
    });
    expect(okConfirm.status).toBe(200);
    expect(okConfirm.body.data.changed).toBe(true);

    // Old session B must be immediately revoked via tokenVersion mismatch!
    const oldSessionCheck = await sessionB.get('/api/v1/auth/me');
    expect(oldSessionCheck.status).toBe(401);

    // Current rotated session remains authenticated
    const activeCheck = await sessionA.get('/api/v1/auth/me');
    expect(activeCheck.status).toBe(200);

    // Direct profile PATCH bypass of password must stay impossible
    await sessionA
      .patch('/api/v1/employees/usr_founder')
      .send({ password: 'BypassAttempt99', phone: '+91 99999 88888' });
    const bypassLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'aarav@stackyr.io', password: 'BypassAttempt99' });
    expect(bypassLogin.status).toBe(401);
  });

  it('locks Email OTP after 5 failed guesses and enforces 2FA on password reset when enabled', async () => {
    // Non-2FA staff turns on 2FA
    const staffAgent = await loginAs('ananya@stackyr.io');
    const setupRes = await staffAgent.post('/api/v1/auth/2fa/setup');
    expect(setupRes.status).toBe(200);
    let staffTotpSecret = setupRes.body.data.secret;

    // Rotating an already-configured TOTP secret without step-up verification must fail
    const blockedRotate = await staffAgent.post('/api/v1/auth/2fa/setup').send({});
    expect(blockedRotate.status).toBe(401);

    // Step-up with existing valid TOTP code rotates cleanly
    const okRotate = await staffAgent
      .post('/api/v1/auth/2fa/setup')
      .send({ currentCode: authenticator.generate(staffTotpSecret) });
    expect(okRotate.status).toBe(200);
    expect(okRotate.body.data.secret).toBeTruthy();
    staffTotpSecret = okRotate.body.data.secret;

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ananya@stackyr.io' });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data.requires2FA).toBe(true);

    const resetEmail = getTestEmailOutbox().find((m) => m.subject.includes('Password Recovery'));
    expect(resetEmail?.otpCode).toMatch(/^\d{6}$/);

    // Reset without 2FA blocked
    const no2faReset = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'ananya@stackyr.io',
      emailCode: resetEmail.otpCode,
      newPassword: 'ResetPassword#2026',
    });
    expect(no2faReset.status).toBe(401);

    // Brute-force wrong OTP 5 times -> 6th attempt hits 429 code locked
    for (let i = 0; i < 5; i += 1) {
      await request(app).post('/api/v1/auth/reset-password').send({
        email: 'ananya@stackyr.io',
        emailCode: '999999',
        newPassword: 'ResetPassword#2026',
        twoFactorCode: authenticator.generate(staffTotpSecret),
      });
    }
    const lockedRes = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'ananya@stackyr.io',
      emailCode: resetEmail.otpCode,
      newPassword: 'ResetPassword#2026',
      twoFactorCode: authenticator.generate(staffTotpSecret),
    });
    expect(lockedRes.status).toBe(429);

    // Re-issue clean code & reset successfully with TOTP 2FA
    await request(app).post('/api/v1/auth/forgot-password').send({ email: 'ananya@stackyr.io' });
    const freshMail = getTestEmailOutbox().find((m) => m.subject.includes('Password Recovery'));
    const okReset = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'ananya@stackyr.io',
      emailCode: freshMail.otpCode,
      newPassword: 'ResetPassword#2026',
      twoFactorCode: authenticator.generate(staffTotpSecret),
    });
    expect(okReset.status).toBe(200);

    // Verify new password + live TOTP login succeeds
    const reLogin = await loginAs(
      'ananya@stackyr.io',
      'ResetPassword#2026',
      authenticator.generate(staffTotpSecret)
    );
    expect((await reLogin.get('/api/v1/auth/me')).status).toBe(200);
  });

  it('dispatches portal-wide escaped HTML email alerts across features & respects Founder Hub RBAC + encrypted SMTP config', async () => {
    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const founder = await loginAs(
      'aarav@stackyr.io',
      'NewStrongPassword!9',
      authenticator.generate(founderSeed.totpSecret)
    );
    const admin = await loginAs('vikram@stackyr.io');
    const payout = await loginAs('riya@stackyr.io');

    // 1. RBAC blocks PAYOUT from Email Hub, blocks ADMIN from custom external relay & SMTP config
    expect((await payout.get('/api/v1/emails/overview')).status).toBe(403);
    expect(
      (
        await admin.put('/api/v1/emails/config').send({
          provider: 'GMAIL_SMTP',
          smtpUser: 'attacker@gmail.com',
        })
      ).status
    ).toBe(403);
    expect(
      (
        await admin.post('/api/v1/emails/send').send({
          audienceMode: 'CUSTOM',
          customEmails: ['external@evil.com'],
          subject: 'Unauthorized Relay',
          bodyText: 'Should be rejected',
        })
      ).status
    ).toBe(403);

    // 2. Founder configures Free Gmail SMTP with App Password; password is AES-256-GCM encrypted & NEVER leaked back
    const cfgRes = await founder.put('/api/v1/emails/config').send({
      enabled: true,
      provider: 'GMAIL_SMTP',
      smtpUser: 'founder-ops@gmail.com',
      smtpPassword: 'abcd-efgh-ijkl-mnop',
      fromName: 'STACKYR Security Ops',
    });
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.data.hasSmtpPassword).toBe(true);
    expect(cfgRes.body.data.smtpPassword).toBeUndefined();
    expect(cfgRes.body.data.smtpPassEncrypted).toBeUndefined();

    const pub = await request(app).get('/api/v1/company/public-config');
    expect(pub.body.data.emailSettings).toBeUndefined();

    const snap = await founder.get('/api/v1/bootstrap/state');
    expect(snap.body.data.companySettings.emailSettings.smtpPassEncrypted).toBeUndefined();
    expect(snap.body.data.companySettings.emailSettings.hasSmtpPassword).toBe(true);

    // 3. Founder sends Hub Broadcast with XSS attempt -> safely HTML escaped + logged
    clearTestEmailOutbox();
    const hubSend = await founder.post('/api/v1/emails/send').send({
      audienceMode: 'ROLE',
      targetRoles: ['HR'],
      templateKey: 'EXECUTIVE_ANNOUNCEMENT',
      priority: 'HIGH',
      subject: 'Audit Alert <script>alert(1)</script>',
      bodyText: 'Hello <img src=x onerror=alert(1)> team.',
      ctaPath: '/dashboard',
      alsoPushInPortal: true,
    });
    expect(hubSend.status).toBe(201);
    const rendered = getTestEmailOutbox()[0];
    expect(rendered.recipients).toEqual(['neha@stackyr.io']);
    expect(rendered.html).not.toContain('<script>');
    expect(rendered.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(rendered.html).toContain('&lt;img src=x onerror=alert(1)&gt;');

    // 4. Portal-wide workflow trigger (Leave request) sends HR/Founder email automatically
    clearTestEmailOutbox();
    const leaveRes = await payout.post('/api/v1/leaves').send({
      type: 'CASUAL',
      fromDate: '2026-12-20',
      toDate: '2026-12-21',
      reason: 'Family event',
    });
    expect(leaveRes.status).toBe(201);
    const leaveMail = getTestEmailOutbox().find((m) => m.subject.includes('Leave'));
    expect(leaveMail).toBeTruthy();
    expect(leaveMail.recipients).toContain('aarav@stackyr.io');
    expect(leaveMail.recipients).toContain('neha@stackyr.io');

    // 5. Security guards: reject NoSQL-like object payloads & suspended user cookies
    const badLogin = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: { $ne: '' }, password: 'password123' });
    expect(badLogin.status).toBe(400);

    await founder.patch('/api/v1/employees/usr_payout').send({ status: 'SUSPENDED' });
    const suspendedCheck = await payout.get('/api/v1/auth/me');
    expect(suspendedCheck.status).toBe(403);
  });

  it('allows Founder and Admin to update any employee login email or their own email with RBAC & uniqueness guards', async () => {
    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const founder = await loginAs(
      'aarav@stackyr.io',
      'NewStrongPassword!9',
      authenticator.generate(founderSeed.totpSecret)
    );
    const admin = await loginAs('vikram@stackyr.io');
    const hr = await loginAs('neha@stackyr.io');
    const staff = await loginAs('meera@stackyr.io');

    // STAFF & HR cannot change login emails (403)
    expect((await staff.patch('/api/v1/employees/usr_staff_apps').send({ email: 'staff-new@stackyr.io' })).status).toBe(403);
    expect((await hr.patch('/api/v1/employees/usr_staff_apps').send({ email: 'hr-hack@stackyr.io' })).status).toBe(403);

    // ADMIN cannot change FOUNDER email (403)
    expect((await admin.patch('/api/v1/employees/usr_founder').send({ email: 'hijack@stackyr.io' })).status).toBe(403);

    // ADMIN CAN change their own login email AND another employee's email
    const adminSelf = await admin
      .patch('/api/v1/employees/usr_admin_web')
      .send({ email: 'vikram.lead@stackyr.io' });
    expect(adminSelf.status).toBe(200);
    expect(adminSelf.body.data.email).toBe('vikram.lead@stackyr.io');

    const adminOther = await admin
      .patch('/api/v1/employees/usr_staff_apps')
      .send({ email: 'meera.android@stackyr.io' });
    expect(adminOther.status).toBe(200);
    expect(adminOther.body.data.email).toBe('meera.android@stackyr.io');

    // Other employee's old session revoked after email rotation
    expect((await staff.get('/api/v1/auth/me')).status).toBe(401);

    // Duplicate email rejected (409)
    const dupRes = await founder
      .patch('/api/v1/employees/usr_hr')
      .send({ email: 'vikram.lead@stackyr.io' });
    expect(dupRes.status).toBe(409);

    // FOUNDER CAN change their own login email & authenticate with the new email
    clearTestEmailOutbox();
    const founderSelf = await founder
      .patch('/api/v1/employees/usr_founder')
      .send({ email: 'founder@stackyr.bond' });
    expect(founderSelf.status).toBe(200);
    expect(founderSelf.body.data.email).toBe('founder@stackyr.bond');

    const alertMail = getTestEmailOutbox().find((m) => m.subject.includes('Login Email'));
    expect(alertMail?.recipients).toContain('aarav@stackyr.io');
    expect(alertMail?.recipients).toContain('founder@stackyr.bond');

    const newEmailLogin = await loginAs(
      'founder@stackyr.bond',
      'NewStrongPassword!9',
      authenticator.generate(founderSeed.totpSecret)
    );
    expect((await newEmailLogin.get('/api/v1/auth/me')).body.data.user.email).toBe('founder@stackyr.bond');
  });

  it('blocks mass assignment privilege escalation, notification IDOR, NoSQL operator queries, storage snooping, and CSRF origins', async () => {
    await seedDatabase({ force: true, mode: 'demo' });

    const founderSeed = INITIAL_USERS.find((u) => u.role === 'FOUNDER');
    const founder = await loginAs(
      'aarav@stackyr.io',
      'password123',
      authenticator.generate(founderSeed.totpSecret)
    );
    const staff = await loginAs('ananya@stackyr.io');

    // 1. C1: STAFF cannot escalate own permissions, assignedDivisions, or status via PATCH /employees/:id
    const privTry = await staff
      .patch('/api/v1/employees/usr_staff_web')
      .send({ permissions: ['VAULT_UNLOCK', 'SETTINGS_COMPANY', 'PAYROLL_APPROVE'] });
    expect(privTry.status).toBe(403);

    const statusTry = await staff
      .patch('/api/v1/employees/usr_staff_web')
      .send({ assignedDivisions: ['WEB', 'APPS'], status: 'ACTIVE' });
    expect(statusTry.status).toBe(403);

    // 2. C2: STAFF cannot read/delete Founder-only notification (IDOR)
    const founderOnlyNtf = await Notification.create({
      _id: 'ntf_founder_secret',
      recipientRoles: ['FOUNDER'],
      recipientUserIds: ['usr_founder'],
      division: 'ALL',
      category: 'SECURITY',
      type: 'VAULT_REVEAL_DENIED',
      title: 'Founder Security Alert',
      message: 'Confidential alert',
    });

    const delTry = await staff.delete(`/api/v1/notifications/${founderOnlyNtf.id}`);
    expect(delTry.status).toBe(403);
    const readTry = await staff.patch(`/api/v1/notifications/${founderOnlyNtf.id}/read`);
    expect(readTry.status).toBe(403);
    expect(await Notification.findById(founderOnlyNtf.id)).not.toBeNull();

    // 3. H1: Company settings strips unwhitelisted emailSettings mutation & rejects out-of-range fields
    await founder
      .put('/api/v1/company/settings')
      .send({ emailSettings: { smtpPassEncrypted: 'tampered' } });
    const savedCompany = await CompanySettings.findById('global').lean();
    expect(savedCompany.emailSettings?.smtpPassEncrypted).not.toBe('tampered');

    const invalidTax = await founder
      .put('/api/v1/company/settings')
      .send({ defaultTaxPercent: 999 });
    expect(invalidTax.status).toBe(400);

    // 4. H2: Unauthorized staff cannot fetch arbitrary keys via /api/v1/storage/:key
    const storageTry = await staff.get('/api/v1/storage/confidential-client-doc.pdf');
    expect(storageTry.status).toBe(403);

    // 5. H3: NoSQL operator injection in query params rejected (400)
    const auditInject = await founder.get('/api/v1/audit-logs?action[$ne]=USER_LOGIN');
    expect(auditInject.status).toBe(400);
    const taskInject = await staff.get('/api/v1/tasks?workspaceId[$ne]=none');
    expect(taskInject.status).toBe(400);

    // 6. M1: Cross-origin POST from untrusted Origin rejected (403)
    const csrfTry = await founder
      .post('/api/v1/leaves')
      .set('Origin', 'https://evil-attacker.example')
      .send({ type: 'CASUAL', fromDate: '2026-12-20', toDate: '2026-12-21', reason: 'CSRF' });
    expect(csrfTry.status).toBe(403);

    // 7. Default theme publish accepts nullable badgeColors & 'system' mode for FOUNDER, denies STAFF (403)
    const staffDefaultThemeTry = await staff
      .put('/api/v1/company/default-theme')
      .send({ themeId: 'cosmic-glass' });
    expect(staffDefaultThemeTry.status).toBe(403);

    const founderDefaultThemeOk = await founder
      .put('/api/v1/company/default-theme')
      .send({
        themeId: 'aurora-night',
        customThemeData: null,
        appearanceMode: 'system',
        accentColor: null,
        badgeStyle: 'best-match',
        badgeColors: { primary: null, success: null, secondary: null, warning: null, danger: null },
        sidebarTheme: 'match',
        sidebarCustomColor: '#0B1020',
        sidebarPosition: 'left',
      });
    expect(founderDefaultThemeOk.status).toBe(200);
    expect(founderDefaultThemeOk.body.data.themeId).toBe('aurora-night');

    // 8. Email HTML template embeds uploaded Cloudinary companyLogo cleanly
    await founder.put('/api/v1/company/settings').send({
      companyLogo: 'https://res.cloudinary.com/demo/image/upload/v123/stackyr/branding/logo.png',
    });
    clearTestEmailOutbox();
    const logoMailRes = await founder.post('/api/v1/emails/test').send({});
    expect(logoMailRes.status).toBe(200);
    const logoMail = getTestEmailOutbox()[0];
    expect(logoMail?.html).toContain(
      'https://res.cloudinary.com/demo/image/upload/c_pad,w_128,h_128,b_transparent,f_png,q_auto/v123/stackyr/branding/logo.png'
    );

    // 9. Newly onboarded employee without password sets password via Email OTP Create Password flow
    clearTestEmailOutbox();
    const onboardRes = await founder.post('/api/v1/employees').send({
      name: 'Rohan Das',
      email: 'rohan.payout@stackyr.io',
      designation: 'Finance Officer',
      role: 'PAYOUT',
      division: 'ALL',
      baseSalary: 68000,
    });
    expect(onboardRes.status).toBe(201);

    // Must NOT allow legacy hardcoded 'password123'
    const prematureLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'rohan.payout@stackyr.io',
      password: 'password123',
    });
    expect(prematureLogin.status).toBe(401);
    expect(prematureLogin.body.error).toMatch(/Create Password/i);

    // Request Create Password Email OTP
    clearTestEmailOutbox();
    const createOtpReq = await request(app).post('/api/v1/auth/forgot-password').send({
      email: 'rohan.payout@stackyr.io',
      purpose: 'create',
    });
    expect(createOtpReq.status).toBe(200);
    expect(createOtpReq.body.data.requires2FA).toBe(false);
    expect(createOtpReq.body.data.needsPasswordSetup).toBe(true);

    const createOtpMail = getTestEmailOutbox().find((m) => m.subject.includes('Create Your Workspace Password'));
    expect(createOtpMail?.otpCode).toMatch(/^\d{6}$/);

    // Confirm Email OTP & set new password
    const setPassRes = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'rohan.payout@stackyr.io',
      emailCode: createOtpMail.otpCode,
      newPassword: 'RohanStrongPass!26',
    });
    expect(setPassRes.status).toBe(200);
    expect(setPassRes.body.data.created).toBe(true);

    // Log in with newly created password
    const rohanAgent = request.agent(app);
    const rohanLogin = await rohanAgent.post('/api/v1/auth/login').send({
      email: 'rohan.payout@stackyr.io',
      password: 'RohanStrongPass!26',
    });
    expect(rohanLogin.status).toBe(200);
    expect(rohanLogin.body.data.user.email).toBe('rohan.payout@stackyr.io');
  });
});
