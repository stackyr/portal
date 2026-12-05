import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

function extractPlainText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractPlainText).join(' ');
  if (React.isValidElement(node)) {
    return extractPlainText(node.props?.children);
  }
  return '';
}

const VERB_PROGRESS_RULES = [
  [/\bdelete\b/i, 'Deleting...'],
  [/\bremove\b/i, 'Removing...'],
  [/\bupdate\b/i, 'Updating...'],
  [/\bsave\b/i, 'Saving...'],
  [/\bsubmit\b/i, 'Submitting...'],
  [/\bcreate\b/i, 'Creating...'],
  [/\bgenerate\b/i, 'Generating...'],
  [/\badd\b/i, 'Adding...'],
  [/\bonboard\b/i, 'Onboarding...'],
  [/\bapprove\b/i, 'Approving...'],
  [/\breject\b/i, 'Rejecting...'],
  [/\bpublish\b/i, 'Publishing...'],
  [/\bupload\b/i, 'Uploading...'],
  [/\bsend\b/i, 'Sending...'],
  [/\bdispatch\b/i, 'Dispatching...'],
  [/\bdisburse\b/i, 'Disbursing...'],
  [/\bverify\b/i, 'Verifying...'],
  [/\breset\b/i, 'Resetting...'],
  [/\bapply\b/i, 'Applying...'],
  [/\bdownload\b/i, 'Downloading...'],
  [/\bclock\s*(in|out)\b/i, 'Clocking...'],
  [/\brevoke\b/i, 'Revoking...'],
  [/\brestore\b/i, 'Restoring...'],
  [/\bduplicate\b/i, 'Duplicating...'],
  [/\bencrypt\b/i, 'Encrypting...'],
  [/\bmark\b/i, 'Updating...'],
  [/\brequest\b/i, 'Requesting...'],
  [/\bconfirm\b/i, 'Confirming...'],
  [/\bpurge\b/i, 'Purging...'],
  [/\bpost\b/i, 'Posting...'],
];

export function inferLoadingText(children, explicitLoadingText) {
  if (explicitLoadingText) return explicitLoadingText;
  const label = extractPlainText(children).replace(/\s+/g, ' ').trim();
  if (!label) return 'Processing...';
  for (const [pattern, replacement] of VERB_PROGRESS_RULES) {
    if (pattern.test(label)) {
      return replacement;
    }
  }
  return 'Processing...';
}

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
  const [autoLoading, setAutoLoading] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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

  const isLoading = Boolean(loading || autoLoading);
  const isDisabled = disabled || isLoading;
  const resolvedLoadingText = inferLoadingText(children, loadingText);

  const handleClick = (e) => {
    if (isDisabled) return undefined;
    if (!onClick) return undefined;
    const result = onClick(e);
    if (result && typeof result.then === 'function') {
      setAutoLoading(true);
      return Promise.resolve(result).finally(() => {
        if (mountedRef.current) setAutoLoading(false);
      });
    }
    return result;
  };

  return (
    <button
      type={type}
      disabled={isDisabled}
      onClick={onClick ? handleClick : undefined}
      aria-busy={isLoading || undefined}
      className={`${variantClass} ${sizeClass} ${isLoading ? 'opacity-80 cursor-wait' : ''} ${className}`}
      {...rest}
    >
      {isLoading && <Loader2 className="w-4 h-4 animate-spin shrink-0" />}
      {isLoading ? resolvedLoadingText : children}
    </button>
  );
}
