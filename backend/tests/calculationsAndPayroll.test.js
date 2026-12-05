import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  calculateAppMargin,
  calculateNetPayable,
  calculateQuotationTotals,
  calculateSquadBonus,
} from '../src/utils/calculations.js';
import { loginAs, setupTestDb, teardownTestDb } from './setup.js';

beforeAll(async () => {
  await setupTestDb();
});

afterAll(async () => {
  await teardownTestDb();
});

describe('Calculations Parity, Payroll Lifecycle & Payout UTR Integrity', () => {
  it('matches financial formula invariants exactly', () => {
    expect(
      calculateNetPayable({
        baseAmount: 80000,
        bonuses: 5000,
        appMarginBonus: 2500,
        allowances: 2000,
        deductions: 3000,
      }).netPayable
    ).toBe(86500);

    expect(
      calculateQuotationTotals({
        items: [
          { quantity: 2, unitPrice: 10000 },
          { quantity: 1, unitPrice: 5000 },
        ],
        discountType: 'PERCENT',
        discountValue: 10,
        taxPercent: 18,
      })
    ).toEqual({
      subtotal: 25000,
      discount: 2500,
      taxableAmount: 22500,
      tax: 4050,
      totalINR: 26550,
    });

    const mCustom = calculateAppMargin({
      admobINR: 30000,
      iapINR: 20000,
      platformFeeRatePercent: 30,
      adSpendINR: 5000,
    });
    expect(mCustom.platformFeesINR).toBe(6000);
    expect(mCustom.netMarginINR).toBe(39000);

    const b = calculateSquadBonus({
      netMarginINR: 40000,
      minMarginThresholdINR: 15000,
      bonusType: 'PERCENT',
      bonusValue: 20,
      squadMemberIds: ['u1', 'u2'],
    });
    expect(b).toEqual({ eligible: true, totalPoolINR: 8000, perMemberINR: 4000 });
  });

  it('enforces HR Draft -> Founder Approval -> Payout UTR disbursement + anti-duplicate guards', async () => {
    const hrAgent = await loginAs('neha@stackyr.io');
    const founderAgent = await loginAs('aarav@stackyr.io');
    const payoutAgent = await loginAs('riya@stackyr.io');

    // Create January 2027 payroll draft
    const draftRes = await hrAgent.post('/api/v1/payrolls').send({
      staffId: 'usr_staff_web',
      month: 'January',
      year: 2027,
      baseAmount: 88000,
      bonuses: 5000,
      allowances: 2000,
      deductions: 1000,
      submitForReview: false,
    });
    expect(draftRes.status).toBe(201);
    const payId = draftRes.body.data.id;
    expect(draftRes.body.data.netPayable).toBe(94000);
    expect(draftRes.body.data.status).toBe('HR_DRAFT');

    // Duplicate payroll cycle for same staff+month+year blocked
    const dupDraft = await hrAgent.post('/api/v1/payrolls').send({
      staffId: 'usr_staff_web',
      month: 'January',
      year: 2027,
      baseAmount: 88000,
    });
    expect(dupDraft.status).toBe(409);

    // HR submits for Founder review
    const submitRes = await hrAgent
      .patch(`/api/v1/payrolls/${payId}/status`)
      .send({ nextStatus: 'FOUNDER_REVIEW' });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.data.status).toBe('FOUNDER_REVIEW');

    // HR cannot approve payroll
    const hrApproveTry = await hrAgent
      .patch(`/api/v1/payrolls/${payId}/status`)
      .send({ nextStatus: 'FOUNDER_APPROVED' });
    expect(hrApproveTry.status).toBe(403);

    // Payout cannot disburse before Founder approval
    const earlyDisburse = await payoutAgent
      .post(`/api/v1/payrolls/${payId}/disburse`)
      .send({ transactionId: 'UTR20270131NEW01' });
    expect(earlyDisburse.status).toBe(400);

    // Founder approves
    const approveRes = await founderAgent
      .patch(`/api/v1/payrolls/${payId}/status`)
      .send({ nextStatus: 'FOUNDER_APPROVED', comment: 'Approved Jan cycle' });
    expect(approveRes.status).toBe(200);

    // Payout cannot reuse seeded UTR from pay_nov_1
    const dupUtr = await payoutAgent
      .post(`/api/v1/payrolls/${payId}/disburse`)
      .send({ transactionId: 'UTR20261130STK006' });
    expect(dupUtr.status).toBe(409);

    // Valid unique UTR succeeds
    const paidRes = await payoutAgent
      .post(`/api/v1/payrolls/${payId}/disburse`)
      .send({ transactionId: 'UTR20270131NEW01' });
    expect(paidRes.status).toBe(200);
    expect(paidRes.body.data.status).toBe('PAID');

    // Further mutation after PAID is blocked
    const postPaidHold = await founderAgent
      .patch(`/api/v1/payrolls/${payId}/status`)
      .send({ nextStatus: 'ON_HOLD' });
    expect(postPaidHold.status).toBe(409);
  });

  it('supports daily attendance clock-in/clock-out and blocks second clock-out', async () => {
    const staffAgent = await loginAs('devansh@stackyr.io');
    const inRes = await staffAgent.post('/api/v1/attendance/clock').send();
    expect(inRes.status).toBe(201);
    expect(inRes.body.data.action).toBe('CHECK_IN');

    const outRes = await staffAgent.post('/api/v1/attendance/clock').send();
    expect(outRes.status).toBe(200);
    expect(outRes.body.data.action).toBe('CHECK_OUT');

    const repeatRes = await staffAgent.post('/api/v1/attendance/clock').send();
    expect(repeatRes.status).toBe(409);
  });
});
