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
      ? 'water-pill !border-red-400/40 !bg-red-500/20 hover:!border-red-400 text-red-100'
      : variant === 'emerald'
      ? 'water-pill !border-emerald-400/45 !bg-emerald-500/20 hover:!border-emerald-400'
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
