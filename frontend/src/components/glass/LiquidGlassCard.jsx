import React from 'react';
import { useTheme } from '../../contexts/ThemeContext';

export default function LiquidGlassCard({
  children,
  className = '',
  padding,
  hover = false,
  noBlur = false,
  loading = false,
  skeletonLines = 3,
  onClick,
  as: Component = 'div',
}) {
  const { prefs } = useTheme();
  const isReduced = prefs.animationMode === 'none' || prefs.animationMode === 'reduced';
  const hoverClass = hover && !isReduced && !loading ? 'hover:-translate-y-0.5' : '';

  return (
    <Component
      onClick={loading ? undefined : onClick}
      style={{ padding: padding || 'var(--density-pad)' }}
      className={`${noBlur ? 'liquid-glass-plain' : 'liquid-glass'} ${hoverClass} ${onClick && !loading ? 'cursor-pointer' : ''} ${className}`}
      aria-busy={loading || undefined}
    >
      {loading ? (
        <div className="space-y-3 w-full">
          <div className="h-4 w-2/5 rounded-lg glass-shimmer" />
          {Array.from({ length: Math.max(1, skeletonLines - 1) }).map((_, i) => (
            <div
              key={i}
              className={`h-3 rounded-lg glass-shimmer ${i % 2 === 0 ? 'w-full' : 'w-4/5'}`}
            />
          ))}
        </div>
      ) : (
        children
      )}
    </Component>
  );
}
