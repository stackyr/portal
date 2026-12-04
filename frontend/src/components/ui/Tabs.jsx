import React from 'react';
import { motion } from 'framer-motion';

export default function Tabs({ tabs = [], activeTab, onChange, className = '' }) {
  return (
    <div
      className={`inline-flex flex-wrap items-center gap-1.5 p-1 rounded-full border border-[var(--border-primary)] bg-[var(--surface-primary)] backdrop-blur-md ${className}`}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeTab;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={`relative px-4 py-1.5 rounded-full text-xs font-semibold transition flex items-center gap-1.5 cursor-pointer ${
              active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId="stackyrTabPill"
                className="absolute inset-0 rounded-full border border-[var(--accent-primary)]/50"
                style={{
                  background:
                    'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 26%, transparent), color-mix(in srgb, var(--accent-secondary) 22%, transparent))',
                }}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {Icon && <Icon className="w-3.5 h-3.5" />}
              {tab.label}
              {tab.count !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full bg-white/10 text-[10px]">{tab.count}</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
