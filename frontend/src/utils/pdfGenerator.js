import { formatDate, formatINR } from './calculations';

/**
 * Generates and downloads a branded STACKYR PDF Payslip.
 */
export async function generatePayslipPDF({ payout, employee }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  // Cosmic header band
  doc.setFillColor(6, 9, 19);
  doc.rect(0, 0, 595, 110, 'F');
  doc.setFillColor(34, 211, 238);
  doc.rect(0, 108, 595, 3, 'F');

  doc.setTextColor(248, 250, 252);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('STACKYR', 40, 48);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('MASTER OPERATING SYSTEM — OFFICIAL PAYSLIP', 40, 66);
  doc.text(`Salary Period: ${payout.month} ${payout.year}`, 40, 82);

  doc.setTextColor(34, 211, 238);
  doc.setFont('helvetica', 'bold');
  doc.text(`STATUS: ${payout.status}`, 430, 52);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ref: ${payout.transactionId || 'PENDING'}`, 430, 68);

  // Employee Details Box
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Employee Particulars', 40, 145);

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(40, 155, 515, 86, 6, 6);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const details = [
    ['Employee Name', employee?.name || payout.employeeName || '—', 'Employee ID', employee?.employeeId || '—'],
    ['Designation', employee?.designation || '—', 'Division', payout.division || employee?.division || '—'],
    ['Payment Date', payout.paidAt ? formatDate(payout.paidAt) : 'Scheduled', 'UTR / Txn ID', payout.transactionId || 'Awaiting Disbursement'],
  ];

  let y = 178;
  details.forEach(([l1, v1, l2, v2]) => {
    doc.setTextColor(100, 116, 139);
    doc.text(`${l1}:`, 55, y);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(String(v1), 150, y);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`${l2}:`, 315, y);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(String(v2), 405, y);
    doc.setFont('helvetica', 'normal');
    y += 24;
  });

  // Earnings & Deductions Table
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Earnings & Deductions Breakdown', 40, 275);

  doc.setFillColor(241, 245, 249);
  doc.rect(40, 288, 515, 26, 'F');
  doc.setFontSize(10);
  doc.setTextColor(51, 65, 85);
  doc.text('Component', 55, 305);
  doc.text('Amount (INR)', 455, 305);

  const rows = [
    ['Base Salary', formatINR(payout.baseAmount)],
    ['Performance & Approved Bonuses', formatINR(payout.bonuses || 0)],
    ['App Revenue Squad Bonus', formatINR(payout.appMarginBonus || 0)],
    ['Other Allowances', formatINR(payout.allowances || 0)],
    ['Deductions (Tax / Leaves / Adjustments)', `- ${formatINR(payout.deductions || 0)}`],
  ];

  y = 334;
  doc.setFont('helvetica', 'normal');
  rows.forEach(([label, val]) => {
    doc.setTextColor(30, 41, 59);
    doc.text(label, 55, y);
    doc.text(val, 455, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 10, 555, y + 10);
    y += 28;
  });

  // Net Payable Banner
  doc.setFillColor(11, 16, 32);
  doc.roundedRect(40, y + 10, 515, 52, 8, 8, 'F');
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(10);
  doc.text('NET PAYABLE DISBURSEMENT', 55, y + 32);
  doc.setTextColor(52, 211, 153);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(formatINR(payout.netPayable), 415, y + 42);

  // Footer
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('This is a system-generated STACKYR payslip. Verified via Role-Based Payroll Lifecycle.', 40, 775);

  const safeName = (employee?.name || payout.employeeName || 'Employee').replace(/\s+/g, '_');
  doc.save(`STACKYR_Payslip_${safeName}_${payout.month}_${payout.year}.pdf`);
}

/**
 * Generates and downloads a branded STACKYR Quotation PDF.
 */
export async function generateQuotationPDF({ quotation }) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });

  doc.setFillColor(6, 9, 19);
  doc.rect(0, 0, 595, 112, 'F');
  doc.setFillColor(99, 102, 241);
  doc.rect(0, 110, 595, 3, 'F');

  doc.setTextColor(248, 250, 252);
  doc.setFontSize(22);
  doc.setFont('helvetica', 'bold');
  doc.text('STACKYR WEB', 40, 46);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(148, 163, 184);
  doc.text('CLIENT PROPOSAL & COMMERCIAL QUOTATION', 40, 64);
  doc.text(`Quotation ID: ${quotation.id}`, 40, 80);

  doc.setTextColor(34, 211, 238);
  doc.setFont('helvetica', 'bold');
  doc.text(`STATUS: ${quotation.status}`, 410, 50);
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.text(`Date: ${formatDate(quotation.createdAt)}`, 410, 68);

  // Client Info
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Prepared For', 40, 145);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Client: ${quotation.clientName}`, 40, 164);
  doc.text(`Email: ${quotation.clientEmail}`, 40, 180);
  doc.text(`Project: ${quotation.projectTitle || 'Web Platform Engagement'}`, 40, 196);

  // Items header
  doc.setFillColor(241, 245, 249);
  doc.rect(40, 222, 515, 24, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  doc.text('Module / Service', 50, 238);
  doc.text('Category', 270, 238);
  doc.text('Qty', 370, 238);
  doc.text('Amount (INR)', 455, 238);

  let y = 264;
  doc.setFont('helvetica', 'normal');
  (quotation.items || []).forEach((item) => {
    const lineTotal = (Number(item.quantity) || 1) * (Number(item.unitPrice) || 0);
    doc.setTextColor(15, 23, 42);
    doc.text(String(item.name || '').slice(0, 34), 50, y);
    doc.setTextColor(100, 116, 139);
    doc.text(String(item.category || 'MODULE'), 270, y);
    doc.text(String(item.quantity || 1), 375, y);
    doc.setTextColor(15, 23, 42);
    doc.text(formatINR(lineTotal), 455, y);
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y + 8, 555, y + 8);
    y += 24;
  });

  y += 14;
  const summary = [
    ['Subtotal', formatINR(quotation.subtotal)],
    ['Discount', `- ${formatINR(quotation.discount || 0)}`],
    [`GST / Tax (${quotation.taxPercent ?? 18}%)`, formatINR(quotation.tax)],
  ];
  summary.forEach(([k, v]) => {
    doc.setTextColor(71, 85, 105);
    doc.text(k, 355, y);
    doc.setTextColor(15, 23, 42);
    doc.text(v, 455, y);
    y += 20;
  });

  doc.setFillColor(11, 16, 32);
  doc.roundedRect(340, y + 6, 215, 44, 6, 6, 'F');
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.text('TOTAL INVESTMENT (INR)', 355, y + 23);
  doc.setTextColor(34, 211, 238);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(formatINR(quotation.totalINR), 355, y + 40);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Generated by STACKYR Master Operating System — Founder Authorization Required for Official Issue.', 40, 775);

  doc.save(`STACKYR_Quotation_${quotation.id}.pdf`);
}
