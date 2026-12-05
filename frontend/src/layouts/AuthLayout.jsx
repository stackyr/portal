import React, { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import FloatingOrbs from '../components/glass/FloatingOrbs';
import { PageLoadingScreen } from '../components/ui/LoadingSkeleton';
import { useTheme } from '../contexts/ThemeContext';

export default function AuthLayout() {
  const { prefs } = useTheme();
  const isInstant = prefs.animationMode === 'none';

  return (
    <div className="min-h-[100dvh] relative flex items-center justify-center p-4 sm:p-6 lg:p-10 overflow-hidden">
      <FloatingOrbs />

      {/* Subtle architectural dot-grid backdrop for crisp glass refraction */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-[0.22]"
        style={{
          backgroundImage:
            'radial-gradient(color-mix(in srgb, var(--text-secondary) 35%, transparent) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
          maskImage: 'radial-gradient(ellipse 75% 75% at 50% 50%, #000 35%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 75% at 50% 50%, #000 35%, transparent 100%)',
        }}
      />

      <motion.div
        initial={isInstant ? false : { opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[1060px] relative z-10"
      >
        <Suspense fallback={<PageLoadingScreen />}>
          <Outlet />
        </Suspense>
      </motion.div>
    </div>
  );
}
