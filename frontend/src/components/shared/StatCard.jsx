import React from 'react';
import LiquidGlassCard from '../glass/LiquidGlassCard';
import { ShimmerBar } from '../ui/LoadingSkeleton';

export default function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  trend,
  accent = 'var(--accent-primary)',
  loading = false,
  onClick,
}) {
  if (loading) {
    return (
      <LiquidGlassCard className="flex items-start justify-between gap-4" aria-busy="true">
        <div className="min-w-0 flex-1 space-y-2">
          <ShimmerBar className="h-3 w-24 rounded-md" />
          <ShimmerBar className="h-7 w-28 rounded-lg" />
          <ShimmerBar className="h-3 w-32 rounded-md" />
        </div>
        <ShimmerBar className="w-10 h-10 rounded-xl shrink-0" />
      </LiquidGlassCard>
    );
  }

  return (
    <LiquidGlassCard hover={Boolean(onClick)} onClick={onClick} className="flex items-start justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">{label}</p>
        <p className="text-2xl font-bold tabular-nums tracking-tight text-[var(--text-primary)] truncate">{value}</p>
        {(sub || trend) && (
          <div className="flex items-center gap-2 pt-0.5 text-xs">
            {trend && <span className="font-semibold text-emerald-400">{trend}</span>}
            {sub && <span className="text-[var(--text-secondary)] truncate">{sub}</span>}
          </div>
        )}
      </div>
      {Icon && (
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/15"
          style={{ background: `color-mix(in srgb, ${accent} 16%, transparent)`, color: accent }}
        >
          <Icon className="w-5 h-5" />
        </div>
      )}
    </LiquidGlassCard>
  );
}
