import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';

export default function GlassDropdown({ trigger, children, align = 'right', className = '' }) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 12, right: 'auto' });
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const top = Math.min(vh - 120, rect.bottom + 10);

    if (vw < 640) {
      setCoords({
        top,
        left: margin,
        right: margin,
      });
    } else if (align === 'left') {
      setCoords({
        top,
        left: Math.max(margin, Math.min(rect.left, vw - 280)),
        right: 'auto',
      });
    } else {
      const rightOffset = Math.max(margin, vw - rect.right);
      setCoords({
        top,
        left: 'auto',
        right: rightOffset,
      });
    }
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className={`relative inline-block ${className}`} ref={triggerRef}>
      <div onClick={() => setOpen((o) => !o)} className="cursor-pointer">
        {trigger}
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <>
                {/* Invisible click-outside catcher (keeps page behind sharp & unblurred) */}
                <div
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 z-[74]"
                />

                <motion.div
                  ref={panelRef}
                  initial={{ opacity: 0, y: 8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.97 }}
                  transition={{ duration: 0.16 }}
                  className="fixed z-[75] sm:min-w-[260px] max-h-[calc(100dvh-5rem)] overflow-y-auto glass-scroll overscroll-contain liquid-glass p-2.5 shadow-2xl"
                  style={{
                    top: coords.top,
                    left: coords.left,
                    right: coords.right,
                    background: 'color-mix(in srgb, var(--surface-elevated) 88%, var(--app-background))',
                    backdropFilter: 'blur(var(--glass-blur)) saturate(180%)',
                    WebkitBackdropFilter: 'blur(var(--glass-blur)) saturate(180%)',
                  }}
                >
                  {typeof children === 'function' ? children(() => setOpen(false)) : children}
                </motion.div>
              </>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
