import {
  INITIAL_APP_BONUSES,
  INITIAL_APP_REVENUES,
  INITIAL_APPS,
  INITIAL_ATTENDANCE,
  INITIAL_AUDIT_LOGS,
  INITIAL_CLIENT_INTAKES,
  INITIAL_CLOSED_TESTING,
  INITIAL_COMPANY_SETTINGS,
  INITIAL_DOCUMENTS,
  INITIAL_LEAVES,
  INITIAL_LIBRARY_ITEMS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYROLLS,
  INITIAL_QUOTATIONS,
  INITIAL_TASKS,
  INITIAL_USERS,
  INITIAL_VAULT_CREDENTIALS,
  INITIAL_WORKSPACES,
} from '../mock/seedData.js';

const DB_STORAGE_KEY = 'stackyr_db_v1';

export function buildSeedDatabase() {
  return {
    companySettings: structuredClone(INITIAL_COMPANY_SETTINGS),
    users: structuredClone(INITIAL_USERS),
    workspaces: structuredClone(INITIAL_WORKSPACES),
    tasks: structuredClone(INITIAL_TASKS),
    payrolls: structuredClone(INITIAL_PAYROLLS),
    attendance: structuredClone(INITIAL_ATTENDANCE),
    leaves: structuredClone(INITIAL_LEAVES),
    libraryItems: structuredClone(INITIAL_LIBRARY_ITEMS),
    clientIntakes: structuredClone(INITIAL_CLIENT_INTAKES),
    quotations: structuredClone(INITIAL_QUOTATIONS),
    documents: structuredClone(INITIAL_DOCUMENTS),
    apps: structuredClone(INITIAL_APPS),
    closedTesting: structuredClone(INITIAL_CLOSED_TESTING),
    appRevenues: structuredClone(INITIAL_APP_REVENUES),
    appBonuses: structuredClone(INITIAL_APP_BONUSES),
    vaultCredentials: structuredClone(INITIAL_VAULT_CREDENTIALS),
    notifications: structuredClone(INITIAL_NOTIFICATIONS),
    auditLogs: structuredClone(INITIAL_AUDIT_LOGS),
  };
}

export function loadDb() {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const seed = buildSeedDatabase();
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    // Merge any newly added top-level keys & nested companySettings defaults safely
    const seed = buildSeedDatabase();
    return {
      ...seed,
      ...parsed,
      companySettings: {
        ...seed.companySettings,
        ...(parsed.companySettings || {}),
        defaultThemeConfig: {
          ...seed.companySettings.defaultThemeConfig,
          ...(parsed.companySettings?.defaultThemeConfig || {}),
        },
        legalAndDocs: {
          ...seed.companySettings.legalAndDocs,
          ...(parsed.companySettings?.legalAndDocs || {}),
        },
      },
    };
  } catch (err) {
    console.warn('Failed to parse localStorage DB, restoring seed:', err);
    const seed = buildSeedDatabase();
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
    return seed;
  }
}

export function saveDb(db) {
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  return db;
}

export function resetDb() {
  const seed = buildSeedDatabase();
  localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
