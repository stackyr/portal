import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { INITIAL_COMPANY_SETTINGS } from '../mock/seedData';
import { USE_MOCK_API } from '../services/api';
import { apiService } from '../services/apiService';
import { loadDb, resetDb } from '../services/mockDb';
import { stackyrService } from '../services/mockServices/stackyrService';
import { syncCompanyBrandHead } from '../utils/brandHeadSync';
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
  const [hydratedUserId, setHydratedUserId] = useState(() => (USE_MOCK_API ? '__MOCK__' : null));
  const [publicHydrated, setPublicHydrated] = useState(() => USE_MOCK_API);
  const [fetchEpoch, setFetchEpoch] = useState(0);
  const fetchTimerRef = useRef(null);
  const inFlightRef = useRef(0);

  useEffect(() => {
    return () => {
      if (fetchTimerRef.current) clearTimeout(fetchTimerRef.current);
    };
  }, []);

  const hydrateLiveData = useCallback(async (withLoader = false) => {
    if (USE_MOCK_API) return null;
    const targetUserId = user?.id || null;
    if (withLoader) {
      inFlightRef.current += 1;
      setIsFetching(true);
    }
    try {
      if (targetUserId) {
        const snap = await apiService.getSnapshot();
        if (snap) setDb((prev) => ({ ...prev, ...snap }));
        setPublicHydrated(true);
        setHydratedUserId(targetUserId);
        return snap;
      }
      const pub = await apiService.getPublicConfig();
      if (pub) {
        setDb((prev) => ({
          ...createEmptyDb(),
          companySettings: { ...prev.companySettings, ...pub },
        }));
      }
      setPublicHydrated(true);
      setHydratedUserId(null);
      return null;
    } catch {
      if (targetUserId) {
        setHydratedUserId(targetUserId);
      }
      setPublicHydrated(true);
      return null;
    } finally {
      if (withLoader) {
        inFlightRef.current = Math.max(0, inFlightRef.current - 1);
        if (inFlightRef.current === 0) {
          setIsFetching(false);
        }
      }
    }
  }, [user]);

  useEffect(() => {
    if (!USE_MOCK_API) {
      if (!user?.id) {
        setHydratedUserId(null);
      }
      hydrateLiveData(Boolean(user));
    }
  }, [user?.id, hydrateLiveData]);

  useEffect(() => {
    if (!USE_MOCK_API && !publicHydrated && hydratedUserId === null) return;
    syncCompanyBrandHead(db.companySettings);
  }, [
    db.companySettings?.companyLogo,
    db.companySettings?.companyName,
    db.companySettings?.brandShortName,
    db.companySettings?.brandTagline,
    publicHydrated,
    hydratedUserId,
  ]);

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
        try {
          await hydrateLiveData(false);
        } catch (syncErr) {
          console.warn('Post-action workspace sync warning:', syncErr);
        }
      } else {
        setDb(loadDb());
      }
      return result;
    },
    [hydrateLiveData]
  );

  const activeService = USE_MOCK_API ? stackyrService : apiService;
  const hasHydrated = USE_MOCK_API || !user?.id || hydratedUserId === user.id;
  const effectiveIsFetching = isFetching || !hasHydrated;

  return (
    <DataContext.Provider
      value={{
        db,
        isFetching: effectiveIsFetching,
        hasHydrated,
        publicHydrated: USE_MOCK_API || publicHydrated || hydratedUserId !== null,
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
