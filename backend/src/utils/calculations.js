/**
 * Centralized business & financial calculation engine for STACKYR OS Backend.
 * 1:1 parity with frontend/src/utils/calculations.js (All monetary amounts in INR).
 */

export function calculateNetPayable({
  baseAmount = 0,
  bonuses = 0,
  appMarginBonus = 0,
  allowances = 0,
  deductions = 0,
}) {
  const gross =
    Math.max(0, Number(baseAmount) || 0) +
    Math.max(0, Number(bonuses) || 0) +
    Math.max(0, Number(appMarginBonus) || 0) +
    Math.max(0, Number(allowances) || 0);
  const cleanDeductions = Math.max(0, Number(deductions) || 0);
  const net = Math.max(0, gross - cleanDeductions);
  return {
    gross: Math.round(gross),
    deductions: Math.round(cleanDeductions),
    netPayable: Math.round(net),
  };
}

export function calculateQuotationTotals({
  items = [],
  discountType = 'FLAT',
  discountValue = 0,
  taxPercent = 18,
}) {
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(0, Number(item.quantity ?? 1));
    const unitPrice = Math.max(0, Number(item.unitPrice ?? item.rate ?? 0));
    return sum + qty * unitPrice;
  }, 0);

  const rawDiscount =
    discountType === 'PERCENT'
      ? (subtotal * Math.min(100, Math.max(0, Number(discountValue) || 0))) / 100
      : Math.max(0, Number(discountValue) || 0);

  const discount = Math.min(subtotal, Math.round(rawDiscount));
  const taxableAmount = Math.max(0, subtotal - discount);
  const tax = Math.round((taxableAmount * Math.max(0, Number(taxPercent) || 0)) / 100);
  const totalINR = Math.round(taxableAmount + tax);

  return {
    subtotal: Math.round(subtotal),
    discount,
    taxableAmount: Math.round(taxableAmount),
    tax,
    totalINR,
  };
}

export function calculateAppMargin({
  admobINR = 0,
  iapINR = 0,
  otherRevenueINR = 0,
  platformFeeRatePercent = 15,
  customPlatformFeesINR = null,
  adSpendINR = 0,
  operationalCostINR = 0,
  squadCostINR = 0,
}) {
  const admob = Math.max(0, Number(admobINR) || 0);
  const iap = Math.max(0, Number(iapINR) || 0);
  const other = Math.max(0, Number(otherRevenueINR) || 0);
  const totalRevenue = admob + iap + other;

  const computedPlatformFees =
    customPlatformFeesINR !== null && customPlatformFeesINR !== undefined && customPlatformFeesINR !== ''
      ? Math.max(0, Number(customPlatformFeesINR) || 0)
      : Math.round((iap * Math.max(0, Number(platformFeeRatePercent) || 0)) / 100);

  const adSpend = Math.max(0, Number(adSpendINR) || 0);
  const operationalCost = Math.max(0, Number(operationalCostINR) || 0);
  const squadCost = Math.max(0, Number(squadCostINR) || 0);
  const totalExpenses = computedPlatformFees + adSpend + operationalCost + squadCost;
  const netMarginINR = Math.round(totalRevenue - totalExpenses);
  const marginPercent = totalRevenue > 0 ? Number(((netMarginINR / totalRevenue) * 100).toFixed(2)) : 0;

  return {
    totalRevenue: Math.round(totalRevenue),
    platformFeesINR: Math.round(computedPlatformFees),
    adSpendINR: Math.round(adSpend),
    operationalCostINR: Math.round(operationalCost),
    squadCostINR: Math.round(squadCost),
    totalExpenses: Math.round(totalExpenses),
    netMarginINR,
    marginPercent,
  };
}

export function calculateSquadBonus({
  netMarginINR = 0,
  minMarginThresholdINR = 10000,
  bonusType = 'PERCENT',
  bonusValue = 10,
  squadMemberIds = [],
}) {
  if (netMarginINR < minMarginThresholdINR || !squadMemberIds.length) {
    return {
      eligible: false,
      totalPoolINR: 0,
      perMemberINR: 0,
    };
  }
  const pool =
    bonusType === 'PERCENT'
      ? Math.round((netMarginINR * Math.max(0, Number(bonusValue) || 0)) / 100)
      : Math.round(Math.max(0, Number(bonusValue) || 0));

  const perMemberINR = Math.round(pool / squadMemberIds.length);
  return {
    eligible: pool > 0,
    totalPoolINR: pool,
    perMemberINR,
  };
}
