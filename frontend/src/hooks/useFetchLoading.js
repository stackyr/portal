import { useEffect, useState } from 'react';
import { useData } from '../contexts/DataContext';
import { useDivision } from '../contexts/DivisionContext';
import { useTheme } from '../contexts/ThemeContext';

/**
 * Coordinates div-wise Liquid Glass shimmer skeletons across dashboards, cards, tables, and lists:
 * 1) Always holds skeletons active while live backend data is still hydrating/fetching (never flashing empty/"no data").
 * 2) Plays a lightweight GPU-accelerated shimmer sweep on mount, dependency/filter changes, division switches, and manual refreshes.
 */
export function useFetchLoading(deps = [], durationMs = 220, includeDivision = true) {
  const { isFetching, hasHydrated, fetchEpoch } = useData();
  const { division } = useDivision();
  const { prefs } = useTheme();
  const isNone = prefs.animationMode === 'none';
  const delay = isNone ? 0 : prefs.animationMode === 'reduced' ? Math.min(110, durationMs) : durationMs;

  const [shimmering, setShimmering] = useState(() => !isNone && delay > 0);
  const divisionKey = includeDivision ? division : 'FIXED';

  useEffect(() => {
    if (isNone || delay <= 0) {
      setShimmering(false);
      return undefined;
    }
    setShimmering(true);
    const timer = setTimeout(() => {
      setShimmering(false);
    }, delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [delay, isNone, fetchEpoch, divisionKey, ...deps]);

  return Boolean(!hasHydrated || isFetching || shimmering);
}
