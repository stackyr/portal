import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import FloatingOrbs from '../glass/FloatingOrbs';
import { loadDb } from '../../services/mockDb';

export function ShimmerBar({ className = 'h-4 w-full rounded-xl' }) {
  return <div className={`glass-shimmer ${className}`} aria-hidden="true" />;
}

export function TopProgressBar({ active = false }) {
  if (!active) return null;
  return (
    <div
      role="progressbar"
      aria-label="Loading module data"
      className="fixed top-0 left-0 right-0 h-[3px] z-[90] overflow-hidden bg-transparent pointer-events-none"
    >
      <div className="h-full w-1/2 liquid-progress-bar shadow-[0_0_12px_var(--accent-primary)]" />
    </div>
  );
}

export function AppSplashLoader({
  title = 'Initializing STACKYR OS',
  subtitle = 'Restoring workspace, security session & Liquid Glass theme...',
  fullScreen = true,
}) {
  const brand = useMemo(() => {
    try {
      const cachedOrg = JSON.parse(localStorage.getItem('stackyr_public_brand_v1') || 'null');
      const settings = cachedOrg || loadDb()?.companySettings || {};
      return {
        shortName: settings.brandShortName || 'STACKYR',
        logo: settings.companyLogo || '',
      };
    } catch {
      return { shortName: 'STACKYR', logo: '' };
    }
  }, []);

  return (
    <div
      role="status"
      aria-label={title}
      className={`${
        fullScreen
          ? 'fixed inset-0 z-50 h-[100dvh] w-full overflow-hidden overscroll-none touch-none'
          : 'min-h-[60vh] relative overflow-hidden'
      } flex flex-col items-center justify-center p-6`}
      style={
        fullScreen
          ? {
              background:
                'radial-gradient(circle at 20% 20%, var(--orb-1, rgba(34, 211, 238, 0.14)), transparent 45%), radial-gradient(circle at 80% 75%, var(--orb-2, rgba(99, 102, 241, 0.16)), transparent 48%), var(--app-background, #060913)',
            }
          : undefined
      }
    >
      {!fullScreen && <FloatingOrbs />}
      <div className="relative z-10 liquid-glass px-8 py-9 max-w-[420px] w-full text-center space-y-5 !rounded-[24px]">
        <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
          <div className="absolute inset-0 liquid-loader-ring" />
          <div className="absolute inset-2 liquid-loader-ring-reverse" />
          {brand.logo ? (
            <img
              src={brand.logo}
              alt={brand.shortName}
              className="w-11 h-11 rounded-2xl object-cover border border-white/25 shadow-lg"
            />
          ) : (
            <div className="w-11 h-11 rounded-2xl water-dock-drop flex items-center justify-center shadow-lg">
              <span className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                {brand.shortName.charAt(0).toUpperCase()}
              </span>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="text-base font-bold tracking-tight text-[var(--text-primary)]">{title}</p>
          <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
        </div>

        <div className="h-1.5 w-full rounded-full overflow-hidden bg-[var(--surface-secondary)] border border-[var(--border-primary)]">
          <div className="h-full w-1/2 rounded-full liquid-progress-bar" />
        </div>
      </div>
    </div>
  );
}

export function StatCardSkeleton({ count = 4, className = 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4' }) {
  return (
    <div className={className} aria-busy="true" aria-label="Loading KPI metrics">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="liquid-glass p-5 flex items-start justify-between gap-4">
          <div className="flex-1 space-y-2.5">
            <ShimmerBar className="h-3 w-24 rounded-lg" />
            <ShimmerBar className="h-7 w-28 rounded-xl" />
            <ShimmerBar className="h-3 w-36 rounded-lg" />
          </div>
          <ShimmerBar className="w-10 h-10 rounded-xl shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function ChartCardSkeleton({ className = '', heightClass = 'h-64' }) {
  const heights = ['h-24', 'h-36', 'h-28', 'h-44', 'h-32', 'h-48', 'h-40'];
  return (
    <div className={`liquid-glass p-5 space-y-4 ${className}`} aria-busy="true" aria-label="Loading chart data">
      <div className="flex items-center justify-between gap-3">
        <div className="space-y-2">
          <ShimmerBar className="h-4 w-44 rounded-lg" />
          <ShimmerBar className="h-3 w-64 max-w-full rounded-lg" />
        </div>
        <ShimmerBar className="h-7 w-20 rounded-full" />
      </div>
      <div className={`${heightClass} flex items-end gap-3 pt-4 px-2 border-b border-[var(--border-primary)] pb-3`}>
        {heights.map((h, i) => (
          <div key={i} className="flex-1 flex flex-col justify-end h-full">
            <ShimmerBar className={`w-full ${h} rounded-t-xl rounded-b-md`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({
  count = 6,
  colsClass = 'grid md:grid-cols-2 xl:grid-cols-3 gap-5',
  showAvatar = false,
}) {
  return (
    <div className={colsClass} aria-busy="true" aria-label="Loading cards">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="liquid-glass p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              {showAvatar && <ShimmerBar className="w-12 h-12 rounded-2xl shrink-0" />}
              <div className="space-y-2 flex-1">
                <ShimmerBar className="h-4 w-3/4 rounded-lg" />
                <ShimmerBar className="h-3 w-1/2 rounded-lg" />
              </div>
            </div>
            <ShimmerBar className="h-6 w-16 rounded-full shrink-0" />
          </div>
          <ShimmerBar className="h-3 w-full rounded-lg" />
          <ShimmerBar className="h-3 w-5/6 rounded-lg" />
          <div className="pt-2 border-t border-[var(--border-primary)] flex items-center justify-between gap-2">
            <ShimmerBar className="h-3 w-24 rounded-lg" />
            <ShimmerBar className="h-7 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 6, cols = 5 }) {
  return (
    <div className="liquid-glass overflow-hidden" aria-busy="true" aria-label="Loading table records">
      <div className="px-4 py-3.5 bg-white/[0.025] border-b border-[var(--border-primary)] flex items-center gap-4">
        {Array.from({ length: cols }).map((_, idx) => (
          <ShimmerBar key={idx} className="h-3 flex-1 rounded-md" />
        ))}
      </div>
      <div className="divide-y divide-[var(--border-primary)]">
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <div key={rowIdx} className="px-4 py-3.5 flex items-center gap-4">
            {Array.from({ length: cols }).map((__, colIdx) => (
              <ShimmerBar
                key={colIdx}
                className={`h-4 rounded-lg flex-1 ${colIdx === 0 ? 'max-w-[180px]' : ''}`}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailPageSkeleton({ showAvatar = true }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Fetching details">
      <ShimmerBar className="h-4 w-36 rounded-lg" />

      <div className="liquid-glass p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          {showAvatar && <ShimmerBar className="w-16 h-16 rounded-2xl shrink-0" />}
          <div className="space-y-2.5">
            <ShimmerBar className="h-6 w-56 rounded-xl" />
            <ShimmerBar className="h-3.5 w-72 max-w-full rounded-lg" />
            <div className="flex gap-2 pt-1">
              <ShimmerBar className="h-5 w-20 rounded-full" />
              <ShimmerBar className="h-5 w-24 rounded-full" />
            </div>
          </div>
        </div>
        <div className="flex gap-2">
          <ShimmerBar className="h-9 w-28 rounded-full" />
          <ShimmerBar className="h-9 w-28 rounded-full" />
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="liquid-glass p-5 space-y-4">
          <ShimmerBar className="h-4 w-36 rounded-lg" />
          <ShimmerBar className="h-10 w-full rounded-xl" />
          <ShimmerBar className="h-10 w-full rounded-xl" />
          <ShimmerBar className="h-10 w-4/5 rounded-xl" />
        </div>
        <div className="lg:col-span-2 liquid-glass p-5 space-y-4">
          <ShimmerBar className="h-4 w-44 rounded-lg" />
          <div className="grid sm:grid-cols-2 gap-3">
            <ShimmerBar className="h-24 w-full rounded-2xl" />
            <ShimmerBar className="h-24 w-full rounded-2xl" />
          </div>
          <ShimmerBar className="h-28 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function PageLoadingScreen() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading page">
      <div className="liquid-glass p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2.5">
          <ShimmerBar className="h-6 w-60 rounded-xl" />
          <ShimmerBar className="h-3.5 w-80 max-w-full rounded-lg" />
        </div>
        <div className="flex gap-2">
          <ShimmerBar className="h-9 w-28 rounded-full" />
          <ShimmerBar className="h-9 w-32 rounded-full" />
        </div>
      </div>

      <StatCardSkeleton count={4} />

      <div className="grid lg:grid-cols-2 gap-6">
        <ChartCardSkeleton />
        <ChartCardSkeleton />
      </div>
    </div>
  );
}

export default function LoadingSkeleton({ rows = 4, className = '' }) {
  return (
    <div className={`space-y-3 ${className}`} aria-busy="true" aria-label="Loading items">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-2xl glass-shimmer"
        />
      ))}
    </div>
  );
}
