import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_COMPANY_SETTINGS } from '../mock/seedData';
import { USE_MOCK_API } from '../services/api';
import { apiService } from '../services/apiService';
import { loadDb, resetDb } from '../services/mockDb';
import { stackyrService } from '../services/mockServices/stackyrService';
import { useAuth } from './AuthContext';

const DataContext = createContext(null);

function createEmptyDb() {
  return {
    companySettings: structuredClone(INITIAL_COMPANY_SETTINGS),
    users: [],
    workspaces: [],
    tasks: [],
    payrolls: [],
    attendance: [],
    leaves: [],
    libraryItems: [],
    clientIntakes: [],
    quotations: [],
    documents: [],
    apps: [],
    closedTesting: [],
    appRevenues: [],
    appBonuses: [],
    vaultCredentials: [],
    notifications: [],
    auditLogs: [],
  };
}

export function DataProvider({ children }) {
  const { user } = useAuth();
  const [db, setDb] = useState(() => (USE_MOCK_API ? loadDb() : createEmptyDb()));
  const [isFetching, setIsFetching] = useState(false);
  const [fetchEpoch, setFetchEpoch] = useState(0);
  const fetchTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, []);

  const hydrateLiveData = useCallback(async (withLoader = false) => {
    if (USE_MOCK_API) return null;
    if (withLoader) setIsFetching(true);
    try {
      if (user) {
        const snap = await apiService.getSnapshot();
        if (snap) setDb((prev) => ({ ...prev, ...snap }));
        return snap;
      }
      const pub = await apiService.getPublicConfig();
      if (pub) {
        setDb((prev) => ({
          ...createEmptyDb(),
          companySettings: { ...prev.companySettings, ...pub },
        }));
      }
      return null;
    } catch {
      return null;
    } finally {
      if (withLoader) setIsFetching(false);
    }
  }, [user]);

  useEffect(() => {
    if (!USE_MOCK_API) {
      hydrateLiveData(Boolean(user));
    }
  }, [user?.id, hydrateLiveData]);

  const triggerFetch = useCallback((durationMs = 220, bumpEpoch = false) => {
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
    async (withAnimation = true) => {
      if (!USE_MOCK_API) {
        if (withAnimation) setFetchEpoch((e) => e + 1);
        await hydrateLiveData(withAnimation);
        return;
      }
      setDb(loadDb());
      if (withAnimation) {
        triggerFetch(240, true);
      }
    },
    [hydrateLiveData, triggerFetch]
  );

  const resetAllData = useCallback(async () => {
    if (!USE_MOCK_API) {
      await hydrateLiveData(true);
      return;
    }
    const fresh = resetDb();
    setDb(fresh);
    triggerFetch(280, true);
  }, [hydrateLiveData, triggerFetch]);

  // Works identically for synchronous mock actions and async live API actions
  const runAction = useCallback(
    async (fn, ...args) => {
      const result = await fn(...args);
      if (!USE_MOCK_API) {
        await hydrateLiveData(false);
      } else {
        setDb(loadDb());
      }
      return result;
    },
    [hydrateLiveData]
  );

  const activeService = USE_MOCK_API ? stackyrService : apiService;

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
        service: activeService,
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
