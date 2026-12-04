import React from 'react';

const baseFieldClass =
  'w-full px-3.5 py-2.5 text-sm rounded-2xl bg-[var(--surface-secondary)] border border-[var(--border-primary)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)] focus:ring-2 focus:ring-[var(--accent-primary)]/15 transition';

export function GlassInput({ label, error, icon: Icon, rightSlot, className = '', inputClassName = '', ...props }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      {label && <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>}
      <div className="relative flex items-center">
        {Icon && (
          <Icon className="w-4 h-4 text-[var(--text-secondary)] absolute left-3.5 pointer-events-none" />
        )}
        <input
          className={`${baseFieldClass} ${Icon ? 'pl-10' : ''} ${rightSlot ? 'pr-10' : ''} ${inputClassName}`}
          {...props}
        />
        {rightSlot && (
          <div className="absolute right-2.5 flex items-center">
            {rightSlot}
          </div>
        )}
      </div>
      {error && <span className="text-xs text-red-400 block">{error}</span>}
    </label>
  );
}

export function GlassSelect({ label, error, children, className = '', ...props }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      {label && <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>}
      <select className={`${baseFieldClass} cursor-pointer`} style={{ colorScheme: 'dark light' }} {...props}>
        {children}
      </select>
      {error && <span className="text-xs text-red-400 block">{error}</span>}
    </label>
  );
}

export function GlassTextarea({ label, error, rows = 3, className = '', ...props }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      {label && <span className="text-xs font-medium text-[var(--text-secondary)]">{label}</span>}
      <textarea rows={rows} className={baseFieldClass} {...props} />
      {error && <span className="text-xs text-red-400 block">{error}</span>}
    </label>
  );
}
