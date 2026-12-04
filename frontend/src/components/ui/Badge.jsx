import React from 'react';

const TONE_CLASSES = {
  neutral: 'bg-[var(--badge-neutral-bg)] text-[var(--badge-neutral-text)] border-[var(--badge-neutral-border)]',
  cyan: 'bg-[var(--badge-cyan-bg)] text-[var(--badge-cyan-text)] border-[var(--badge-cyan-border)]',
  indigo: 'bg-[var(--badge-indigo-bg)] text-[var(--badge-indigo-text)] border-[var(--badge-indigo-border)]',
  emerald: 'bg-[var(--badge-emerald-bg)] text-[var(--badge-emerald-text)] border-[var(--badge-emerald-border)]',
  amber: 'bg-[var(--badge-amber-bg)] text-[var(--badge-amber-text)] border-[var(--badge-amber-border)]',
  red: 'bg-[var(--badge-red-bg)] text-[var(--badge-red-text)] border-[var(--badge-red-border)]',
  purple: 'bg-[var(--badge-purple-bg)] text-[var(--badge-purple-text)] border-[var(--badge-purple-border)]',
};

export function statusTone(status) {
  const s = String(status || '').toUpperCase();
  if (['PAID', 'APPROVED', 'LIVE', 'COMPLETED', 'ACTIVE', 'DONE', 'PUBLISHED', 'PRODUCTION_VERIFIED_LIVE'].includes(s)) {
    return 'emerald';
  }
  if (['FOUNDER_APPROVED', 'READY_FOR_PAYOUT', 'IN_PROGRESS', 'WEB', 'DEVELOPMENT'].includes(s)) {
    return 'cyan';
  }
  if (['FOUNDER_REVIEW', 'PENDING', 'PENDING_FOUNDER', 'UNDER_REVIEW', 'REVIEW', 'CLOSED_TESTING', 'PLAY_REVIEW', 'HIGH', 'ON_LEAVE'].includes(s)) {
    return 'amber';
  }
  if (['REJECTED', 'SUSPENDED', 'CANCELLED', 'URGENT', 'FAILED', 'REVISION_REQUIRED'].includes(s)) {
    return 'red';
  }
  if (['APPS', 'HR_DRAFT', 'DRAFT', 'TODO'].includes(s)) {
    return 'indigo';
  }
  return 'neutral';
}

export default function Badge({ children, tone, className = '' }) {
  const resolved = tone || statusTone(children);
  const styleClass = TONE_CLASSES[resolved] || TONE_CLASSES.neutral;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide border ${styleClass} ${className}`}
    >
      {children}
    </span>
  );
}
