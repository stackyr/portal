import React from 'react';
import { motion } from 'framer-motion';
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
  as = 'div',
}) {
  const { prefs } = useTheme();
  const isReduced = prefs.animationMode === 'none' || prefs.animationMode === 'reduced';
  const Component = hover && !isReduced && !loading ? motion.div : as;

  const motionProps =
    hover && !isReduced && !loading
      ? {
          whileHover: { y: -2, transition: { duration: 0.2 } },
        }
      : {};

  return (
    <Component
      onClick={loading ? undefined : onClick}
      style={{ padding: padding || 'var(--density-pad)' }}
      className={`${noBlur ? 'liquid-glass-plain' : 'liquid-glass'} ${onClick && !loading ? 'cursor-pointer' : ''} ${className}`}
      aria-busy={loading || undefined}
      {...motionProps}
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
