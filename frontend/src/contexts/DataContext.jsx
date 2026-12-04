import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { loadDb, resetDb } from '../services/mockDb';
import { stackyrService } from '../services/mockServices/stackyrService';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const [db, setDb] = useState(() => loadDb());
  const [isFetching, setIsFetching] = useState(false);
  const [fetchEpoch, setFetchEpoch] = useState(0);
  const fetchTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, []);

  const triggerFetch = useCallback((durationMs = 260, bumpEpoch = false) => {
    if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    setIsFetching(true);
    if (bumpEpoch) {
      setFetchEpoch((e) => e + 1);
    }
    fetchTimerRef.current = setTimeout(() => {
      setIsFetching(false);
      fetchTimerRef.current = null;
    }, durationMs);
  }, []);

  const refresh = useCallback(
    (withAnimation = true) => {
      setDb(loadDb());
      if (withAnimation) {
        triggerFetch(280, true);
      }
    },
    [triggerFetch]
  );

  const resetAllData = useCallback(() => {
    const fresh = resetDb();
    setDb(fresh);
    triggerFetch(320, true);
  }, [triggerFetch]);

  // Wrap service actions so any call automatically triggers UI re-render
  const runAction = useCallback((fn, ...args) => {
    const result = fn(...args);
    setDb(loadDb());
    return result;
  }, []);

  return (
    <DataContext.Provider
      value={{
        db,
        isFetching,
        fetchEpoch,
        triggerFetch,
        refresh,
        resetAllData,
        runAction,
        service: stackyrService,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
