import React from 'react';
import { useTheme } from '../../contexts/ThemeContext';

export default function FloatingOrbs() {
  const { prefs } = useTheme();
  const style = prefs.backgroundStyle || 'liquid';

  if (style === 'solid') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none transition-all duration-500"
        style={{ background: 'var(--app-background)' }}
      />
    );
  }

  if (style === 'gradient') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none transition-all duration-500"
        style={{
          background: `
            radial-gradient(90% 75% at 0% 0%, color-mix(in srgb, var(--accent-primary) 22%, transparent), transparent 60%),
            radial-gradient(85% 75% at 100% 100%, color-mix(in srgb, var(--accent-secondary) 22%, transparent), transparent 60%),
            linear-gradient(135deg, var(--app-background) 0%, var(--app-background-secondary) 100%)
          `,
        }}
      />
    );
  }

  if (style === 'ambient') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none transition-all duration-500"
        style={{
          background: `linear-gradient(160deg, var(--app-background), var(--app-background-secondary))`,
        }}
      >
        <div
          className="absolute -top-32 left-1/4 w-[680px] h-[420px] rounded-full blur-[120px] opacity-80 will-change-transform [transform:translateZ(0)]"
          style={{ background: 'var(--orb-1)' }}
        />
        <div
          className="absolute -bottom-32 right-1/5 w-[640px] h-[420px] rounded-full blur-[130px] opacity-75 will-change-transform [transform:translateZ(0)]"
          style={{ background: 'var(--orb-2)' }}
        />
      </div>
    );
  }

  if (style === 'aurora') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none transition-all duration-500"
        style={{
          background: `
            radial-gradient(1100px 520px at 12% 8%, var(--orb-1), transparent 62%),
            radial-gradient(950px 560px at 88% 18%, var(--orb-2), transparent 60%),
            radial-gradient(900px 500px at 50% 95%, var(--orb-3), transparent 62%),
            linear-gradient(155deg, var(--app-background), var(--app-background-secondary))
          `,
        }}
      >
        <div
          className="orb-float absolute top-0 left-[-10%] w-[70vw] h-[36vh] blur-[90px] opacity-65 rotate-[-12deg] will-change-transform"
          style={{
            background: `linear-gradient(90deg, var(--orb-1), var(--orb-2), var(--orb-3))`,
          }}
        />
      </div>
    );
  }

  // Default: 'liquid' (Organic floating water-drop orbs)
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none transition-all duration-500"
      style={{
        background: `linear-gradient(160deg, var(--app-background), var(--app-background-secondary))`,
      }}
    >
      <div
        className="orb-float absolute -top-24 -left-20 w-[460px] h-[460px] blur-[90px] opacity-85 will-change-transform"
        style={{ background: 'var(--orb-1)' }}
      />
      <div
        className="orb-float-delayed absolute top-1/3 -right-24 w-[500px] h-[500px] blur-[105px] opacity-80 will-change-transform"
        style={{ background: 'var(--orb-2)' }}
      />
      <div
        className="orb-float absolute -bottom-28 left-1/3 w-[440px] h-[440px] blur-[95px] opacity-70 will-change-transform"
        style={{ background: 'var(--orb-3)' }}
      />
    </div>
  );
}
