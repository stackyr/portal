import React from 'react';
import { useTheme } from '../../contexts/ThemeContext';

function orbGradient(colorVar) {
  return `radial-gradient(circle at center, ${colorVar} 0%, color-mix(in srgb, ${colorVar} 58%, transparent) 42%, transparent 72%)`;
}

export default function FloatingOrbs() {
  const { prefs } = useTheme();
  const style = prefs.backgroundStyle || 'liquid';

  if (style === 'solid') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none [contain:strict]"
        style={{ background: 'var(--app-background)' }}
      />
    );
  }

  if (style === 'gradient') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none [contain:strict]"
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
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none [contain:strict]"
        style={{
          background: `linear-gradient(160deg, var(--app-background), var(--app-background-secondary))`,
        }}
      >
        <div
          className="absolute -top-48 left-1/5 w-[820px] h-[560px] rounded-full opacity-90 will-change-transform [transform:translateZ(0)]"
          style={{ background: orbGradient('var(--orb-1)') }}
        />
        <div
          className="absolute -bottom-48 right-1/6 w-[780px] h-[560px] rounded-full opacity-85 will-change-transform [transform:translateZ(0)]"
          style={{ background: orbGradient('var(--orb-2)') }}
        />
      </div>
    );
  }

  if (style === 'aurora') {
    return (
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden pointer-events-none [contain:strict]"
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
          className="orb-float absolute -top-12 left-[-10%] w-[85vw] h-[48vh] rounded-full opacity-70 rotate-[-10deg] will-change-transform"
          style={{
            background: `radial-gradient(ellipse at center, var(--orb-1) 0%, var(--orb-2) 45%, transparent 74%)`,
          }}
        />
      </div>
    );
  }

  // Default: 'liquid' (GPU-composited feathered atmospheric water-drop orbs — zero Gaussian blur repaint cost)
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none [contain:strict]"
      style={{
        background: `linear-gradient(160deg, var(--app-background), var(--app-background-secondary))`,
      }}
    >
      <div
        className="orb-float absolute -top-40 -left-36 w-[640px] h-[640px] rounded-full opacity-95 will-change-transform"
        style={{ background: orbGradient('var(--orb-1)') }}
      />
      <div
        className="orb-float-delayed absolute top-1/4 -right-40 w-[680px] h-[680px] rounded-full opacity-90 will-change-transform"
        style={{ background: orbGradient('var(--orb-2)') }}
      />
      <div
        className="orb-float absolute -bottom-44 left-1/4 w-[620px] h-[620px] rounded-full opacity-85 will-change-transform"
        style={{ background: orbGradient('var(--orb-3)') }}
      />
    </div>
  );
}
