import JSZip from 'jszip';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loginAs, setupTestDb, teardownTestDb } from './setup.js';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Task Review Gate, Approvals Queue, Web & Apps Workflows', () => {
  it('enforces Kanban Review Gate & updates workspace progress', async () => {
    const webStaff = await loginAs('ananya@stackyr.io');
    const webAdmin = await loginAs('vikram@stackyr.io');

    const created = await webAdmin.post('/api/v1/tasks').send({
      workspaceId: 'ws_web_1',
      title: 'Implement Safe Area Toast Banner',
      assignedTo: 'usr_staff_web',
      priority: 'HIGH',
    });
    expect(created.status).toBe(201);
    const taskId = created.body.data.id;

    // Staff cannot jump TODO -> DONE
    const directDone = await webStaff
      .patch(`/api/v1/tasks/${taskId}/status`)
      .send({ status: 'DONE' });
    expect(directDone.status).toBe(403);

    // Staff cannot jump TODO -> REVIEW directly
    const directReview = await webStaff
      .patch(`/api/v1/tasks/${taskId}/status`)
      .send({ status: 'REVIEW' });
    expect(directReview.status).toBe(400);

    // Valid progression: TODO -> IN_PROGRESS -> REVIEW
    const prog = await webStaff
      .patch(`/api/v1/tasks/${taskId}/status`)
      .send({ status: 'IN_PROGRESS' });
    expect(prog.status).toBe(200);

    const rev = await webStaff
      .patch(`/api/v1/tasks/${taskId}/status`)
      .send({ status: 'REVIEW', note: 'Ready for code review' });
    expect(rev.status).toBe(200);
    expect(rev.body.data.reviewStatus).toBe('PENDING_REVIEW');

    // Admin approves completion
    const approved = await webAdmin
      .post(`/api/v1/tasks/${taskId}/review`)
      .send({ decision: 'APPROVED', comment: 'Verified cleanly' });
    expect(approved.status).toBe(200);
    expect(approved.body.data.status).toBe('DONE');
    expect(approved.body.data.reviewStatus).toBe('APPROVED');

    // Completed task cannot be reopened by staff
    const reopen = await webStaff
      .patch(`/api/v1/tasks/${taskId}/status`)
      .send({ status: 'IN_PROGRESS' });
    expect(reopen.status).toBe(403);
  });

  it('aggregates /approvals/queue for Founder and rejects unauthorized Staff', async () => {
    const founder = await loginAs('aarav@stackyr.io');
    const staff = await loginAs('ananya@stackyr.io');

    const deny = await staff.get('/api/v1/approvals/queue');
    expect(deny.status).toBe(403);

    const q = await founder.get('/api/v1/approvals/queue');
    expect(q.status).toBe(200);
    expect(q.body.data.quotations.length).toBeGreaterThanOrEqual(1);
    expect(q.body.data.payrolls.length).toBeGreaterThanOrEqual(1);
    expect(q.body.data.leaves.length).toBeGreaterThanOrEqual(1);
  });

  it('auto-creates draft workspace on Web client intake & calculates quotation totals server-side', async () => {
    const webAdmin = await loginAs('vikram@stackyr.io');
    const intakeRes = await webAdmin.post('/api/v1/web/intakes').send({
      clientName: 'Nova FinServe',
      email: 'ops@novafin.in',
      businessCategory: 'Fintech SaaS',
      requirements: 'Client onboarding portal + Razorpay recurring billing.',
    });
    expect(intakeRes.status).toBe(201);
    expect(intakeRes.body.data.workspace.division).toBe('WEB');
    expect(intakeRes.body.data.workspace.status).toBe('DRAFT');

    const quoteRes = await webAdmin.post('/api/v1/web/quotations').send({
      workspaceId: intakeRes.body.data.workspace.id,
      projectTitle: 'Nova FinServe SaaS Portal',
      clientName: 'Nova FinServe',
      items: [{ id: 'q1', name: 'Core Frontend', quantity: 1, unitPrice: 100000 }],
      discountType: 'FLAT',
      discountValue: 10000,
      taxPercent: 18,
    });
    expect(quoteRes.status).toBe(201);
    expect(quoteRes.body.data.subtotal).toBe(100000);
    expect(quoteRes.body.data.totalINR).toBe(106200);
  });

  it('blocks App release to LIVE without Founder authorization & prevents double-counted squad bonus', async () => {
    const appsAdmin = await loginAs('karan@stackyr.io');
    const hr = await loginAs('neha@stackyr.io');
    const founder = await loginAs('aarav@stackyr.io');

    // Create new App
    const appRes = await appsAdmin.post('/api/v1/apps').send({
      workspaceId: 'ws_apps_1',
      name: 'ZenTimer Focus',
      packageName: 'io.stackyr.zentimer',
      platform: 'Flutter',
    });
    expect(appRes.status).toBe(201);
    const appId = appRes.body.data.id;

    // Non-founder cannot move app to LIVE
    const tryLive = await appsAdmin
      .patch(`/api/v1/apps/${appId}/stage`)
      .send({ stage: 'LIVE' });
    expect(tryLive.status).toBe(403);

    // Founder must authorize before LIVE
    const founderEarlyLive = await founder
      .patch(`/api/v1/apps/${appId}/stage`)
      .send({ stage: 'LIVE' });
    expect(founderEarlyLive.status).toBe(400);

    const authRes = await founder.post(`/api/v1/apps/${appId}/release-authorize`).send();
    expect(authRes.status).toBe(200);
    expect(authRes.body.data.founderReleaseApproved).toBe(true);

    const goLive = await founder.patch(`/api/v1/apps/${appId}/stage`).send({ stage: 'LIVE' });
    expect(goLive.status).toBe(200);
    expect(goLive.body.data.releaseStage).toBe('LIVE');

    // Log revenue with custom platformFeeRatePercent (12%) & attach squad bonus once
    const revRes = await appsAdmin.post('/api/v1/apps/revenues').send({
      appId,
      month: 'February',
      year: 2027,
      admobINR: 50000,
      iapINR: 50000,
      platformFeeRatePercent: 12,
      adSpendINR: 10000,
    });
    expect(revRes.status).toBe(201);

    const bonusRes = await hr.post('/api/v1/apps/bonuses/generate').send({
      appId,
      month: 'February',
      year: 2027,
      minMarginThresholdINR: 20000,
      bonusType: 'PERCENT',
      bonusValue: 10,
    });
    expect(bonusRes.status).toBe(201);
    expect(bonusRes.body.data.totalPoolINR).toBe(8400); // 10% of (100000 - 6000 - 10000) = 8400

    // Anti double-counting guard
    const dupBonus = await hr.post('/api/v1/apps/bonuses/generate').send({
      appId,
      month: 'February',
      year: 2027,
      minMarginThresholdINR: 20000,
      bonusType: 'PERCENT',
      bonusValue: 10,
    });
    expect(dupBonus.status).toBe(409);
  });

  it('supports ZIP package upload extraction and zip download in Modular Library', async () => {
    const founder = await loginAs('aarav@stackyr.io');
    const zip = new JSZip();
    zip.file('src/Button.jsx', 'export const GlassBtn = () => <button>Hi</button>;');
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    const createRes = await founder
      .post('/api/v1/library')
      .field('title', 'Glass Button ZIP Kit')
      .field('description', 'Uploaded zip archive kit')
      .field('division', 'WEB')
      .field('category', 'FRONTEND_UI')
      .attach('packageZip', zipBuffer, 'glass-btn.zip');

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.packageMode).toBe('ZIP_PACKAGE');
    expect(createRes.body.data.files[0].name).toBe('Button.jsx');

    const dlRes = await founder.get(`/api/v1/library/${createRes.body.data.id}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-type']).toContain('application/zip');
  });
});
