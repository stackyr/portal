import { useCallback, useRef, useState } from 'react';

/**
 * Tracks async submission/mutation state for forms and actions so submit buttons
 * disable and render loading indicators until the Promise settles.
 */
export function useAsyncSubmit() {
  const [submitting, setSubmitting] = useState(false);
  const lockRef = useRef(false);

  const run = useCallback(async (fn, ...args) => {
    if (lockRef.current) return undefined;
    lockRef.current = true;
    setSubmitting(true);
    try {
      return await fn(...args);
    } finally {
      lockRef.current = false;
      setSubmitting(false);
    }
  }, []);

  const wrap = useCallback(
    (handler) => async (event, ...rest) => {
      if (event?.preventDefault) {
        event.preventDefault();
      }
      if (lockRef.current) return undefined;
      lockRef.current = true;
      setSubmitting(true);
      try {
        return await handler(event, ...rest);
      } finally {
        lockRef.current = false;
        setSubmitting(false);
      }
    },
    []
  );

  return [submitting, wrap, run];
}
