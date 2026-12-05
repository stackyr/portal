import { useEffect, useRef, useState } from 'react';
import { useData } from '../contexts/DataContext';
import { useTheme } from '../contexts/ThemeContext';

/**
 * Triggers a responsive Liquid Glass fetching shimmer on explicit data refreshes (`fetchEpoch`),
 * while keeping synchronous route transitions instant with zero artificial UI hangs.
 */
export function useFetchLoading(_deps = [], durationMs = 220, _includeDivision = true) {
  const { fetchEpoch } = useData();
  const { prefs } = useTheme();
  const prevEpochRef = useRef(fetchEpoch);
  const isNone = prefs.animationMode === 'none';
  const delay = isNone ? 0 : prefs.animationMode === 'reduced' ? Math.min(110, durationMs) : durationMs;

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (fetchEpoch === prevEpochRef.current) return undefined;
    prevEpochRef.current = fetchEpoch;
    if (isNone || delay <= 0) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      setLoading(false);
    }, delay);
    return () => clearTimeout(timer);
  }, [fetchEpoch, delay, isNone]);

  return loading;
}
