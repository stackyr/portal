/**
 * Centralized business & financial calculation engine for STACKYR OS.
 * All monetary amounts use INR (₹).
 */

export function formatINR(amount, options = {}) {
  const numeric = Number(amount) || 0;
  const { compact = false, decimals = 0 } = options;
  if (compact && Math.abs(numeric) >= 100000) {
    if (Math.abs(numeric) >= 10000000) {
      return `₹${(numeric / 10000000).toFixed(2)} Cr`;
    }
    return `₹${(numeric / 100000).toFixed(2)} L`;
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(numeric);
}

export function formatDate(dateStr, includeTime = false) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(includeTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

/**
 * Net Payable = Base Salary + Approved Bonuses + App Revenue Bonus + Other Allowances - Deductions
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
  const net = Math.max(0, gross - Math.max(0, Number(deductions) || 0));
  return {
    gross: Math.round(gross),
    deductions: Math.round(Math.max(0, Number(deductions) || 0)),
    netPayable: Math.round(net),
  };
}

/**
 * Quotation calculation:
 * Subtotal + Applicable Taxes - Discounts = Total Quotation
 */
export function calculateQuotationTotals({
  items = [],
  discountType = 'FLAT', // 'FLAT' | 'PERCENT'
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

/**
 * App Revenue & Net Margin Engine:
 * Platform fees are configurable by transaction category (never hardcoded universal 15%).
 * Net Margin = Total Revenue - Platform Fees - Advertising Expenses - Operational Expenses - Squad Costs
 */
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

  // By default, Play Store service fee applies to IAP / Play billing transactions; overrideable by explicit fee amount
  const computedPlatformFees =
    customPlatformFeesINR !== null && customPlatformFeesINR !== ''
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

/**
 * App Squad Revenue Bonus calculation with threshold check.
 */
export function calculateSquadBonus({
  netMarginINR = 0,
  minMarginThresholdINR = 10000,
  bonusType = 'PERCENT', // 'PERCENT' | 'FLAT'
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
