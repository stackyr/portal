import React from 'react';
import { Loader2 } from 'lucide-react';

export default function WaterPillButton({
  children,
  variant = 'primary', // 'primary' | 'ghost' | 'danger' | 'emerald'
  size = 'md', // 'sm' | 'md' | 'lg'
  className = '',
  disabled = false,
  loading = false,
  loadingText,
  type = 'button',
  onClick,
  ...rest
}) {
  const sizeClass =
    size === 'sm'
      ? 'px-3.5 py-1.5 text-xs font-medium'
      : size === 'lg'
      ? 'px-6 py-3 text-sm font-semibold'
      : 'px-4.5 py-2 text-sm font-medium';

  const variantClass =
    variant === 'ghost'
      ? 'water-pill-ghost'
      : variant === 'danger'
      ? 'water-pill !border-[var(--badge-red-border)] !bg-[var(--badge-red-bg)] !text-[var(--badge-red-text)] hover:brightness-110'
      : variant === 'emerald'
      ? 'water-pill !border-[var(--badge-emerald-border)] !bg-[var(--badge-emerald-bg)] !text-[var(--badge-emerald-text)] hover:brightness-110'
      : 'water-pill';

  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={onClick}
      aria-busy={loading || undefined}
      className={`${variantClass} ${sizeClass} ${loading ? 'opacity-80 cursor-wait' : ''} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {loading && loadingText ? loadingText : children}
    </button>
  );
}
