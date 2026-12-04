import React from 'react';

const TONE_CLASSES = {
  neutral: 'bg-white/10 text-[var(--text-secondary)] border-[var(--border-primary)]',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30',
  indigo: 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  red: 'bg-red-500/15 text-red-300 border-red-400/30',
  purple: 'bg-purple-500/15 text-purple-300 border-purple-400/30',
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
