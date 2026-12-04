import React from 'react';
import { useData } from '../../contexts/DataContext';

export default function BrandLogo({ size = 'md', showSubtitle = false, subtitleOverride }) {
  const { db } = useData();
  const settings = db.companySettings || {};
  const shortName = settings.brandShortName || 'STACKYR';
  const tagline = subtitleOverride || settings.brandTagline || 'Master Operating System';
  const logoUrl = settings.companyLogo || '';

  const boxSize = size === 'lg' ? 'w-11 h-11 text-lg' : 'w-9 h-9 text-sm';

  return (
    <div className="flex items-center gap-2.5 select-none min-w-0">
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={settings.companyName || shortName}
          className={`${boxSize} rounded-2xl object-cover border border-white/20 shadow-lg shrink-0 bg-white/5`}
        />
      ) : (
        <div
          className={`${boxSize} rounded-2xl flex items-center justify-center font-extrabold shadow-lg border border-white/20 shrink-0`}
          style={{
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            color: '#060913',
          }}
        >
          {shortName.charAt(0).toUpperCase()}
        </div>
      )}

      <div className={`leading-tight min-w-0 ${size === 'lg' ? '' : 'hidden sm:block'}`}>
        <div className="font-display font-bold tracking-tight text-sm text-[var(--text-primary)] truncate flex items-center gap-1.5">
          <span className="truncate">{shortName}</span>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-white/10 text-[var(--accent-primary)] shrink-0">
            OS
          </span>
        </div>
        {showSubtitle && (
          <div className="text-[11px] text-[var(--text-secondary)] truncate">{tagline}</div>
        )}
      </div>
    </div>
  );
}
