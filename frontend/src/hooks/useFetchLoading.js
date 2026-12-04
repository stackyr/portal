import { useEffect, useState } from 'react';
import { useData } from '../contexts/DataContext';
import { useDivision } from '../contexts/DivisionContext';
import { useTheme } from '../contexts/ThemeContext';

/**
 * Triggers a responsive Liquid Glass fetching shimmer whenever key dependencies
 * (route id, tab, docKey, division scope, or DataContext.refresh()) change.
 * Respects user animation preference (`animationMode === 'none'` resolves immediately).
 */
export function useFetchLoading(deps = [], durationMs = 260, includeDivision = true) {
  const { fetchEpoch } = useData();
  const { division } = useDivision();
  const { prefs } = useTheme();
  const isNone = prefs.animationMode === 'none';
  const delay = isNone ? 0 : prefs.animationMode === 'reduced' ? Math.min(130, durationMs) : durationMs;

  const [loading, setLoading] = useState(!isNone);

  useEffect(() => {
    if (isNone || delay <= 0) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      setLoading(false);
    }, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchEpoch, includeDivision ? division : 'FIXED', delay, isNone, ...deps]);

  return loading;
}
