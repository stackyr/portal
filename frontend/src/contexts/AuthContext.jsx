import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, extractApiError, USE_MOCK_API } from '../services/api';
import { loadDb, saveDb } from '../services/mockDb';
import { ROLES } from '../utils/permissions';
import {
  clearSessionCookies,
  createSessionCookies,
  getCookie,
} from '../utils/cookies';

const AUTH_STORAGE_KEY = 'stackyr_session_v1';
const LAST_UID_KEY = 'stackyr_last_uid_v1';
const PENDING_2FA_KEY = 'stackyr_pending_2fa_uid';
const AuthContext = createContext(null);

const DEMO_EMAIL_BY_ID = {
  usr_founder: 'aarav@stackyr.io',
  usr_payout: 'riya@stackyr.io',
  usr_hr: 'neha@stackyr.io',
  usr_admin_web: 'vikram@stackyr.io',
  usr_admin_apps: 'karan@stackyr.io',
  usr_staff_web: 'ananya@stackyr.io',
  usr_staff_web2: 'devansh@stackyr.io',
  usr_staff_apps: 'meera@stackyr.io',
  usr_staff_apps2: 'rohan@stackyr.io',
  usr_staff_design: 'sanya@stackyr.io',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [pending2FAUser, setPending2FAUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    if (!USE_MOCK_API) {
      apiClient
        .get('/auth/me')
        .then((res) => {
          if (!active) return;
          const me = res?.data?.data?.user || null;
          setUser(me);
          try {
            if (me?.id) localStorage.setItem(LAST_UID_KEY, me.id);
            else localStorage.removeItem(LAST_UID_KEY);
          } catch {}
        })
        .catch(() => {
          if (!active) return;
          setUser(null);
          try {
            localStorage.removeItem(LAST_UID_KEY);
          } catch {}
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    try {
      const db = loadDb();
      const cookieUid = getCookie('stackyr_session_uid');
      const savedId = cookieUid || localStorage.getItem(AUTH_STORAGE_KEY);
      if (savedId) {
        const found = db.users.find((u) => u.id === savedId && u.status !== 'SUSPENDED');
        if (found) {
          const { password, ...safeUser } = found;
          setUser(safeUser);
          if (!getCookie('stackyr_auth_token')) {
            createSessionCookies(safeUser);
          }
          localStorage.setItem(AUTH_STORAGE_KEY, safeUser.id);
        }
      } else {
        const pendingId = sessionStorage.getItem(PENDING_2FA_KEY);
        if (pendingId) {
          const pendingFound = db.users.find((u) => u.id === pendingId && u.status !== 'SUSPENDED');
          if (pendingFound) setPending2FAUser(pendingFound);
        }
      }
    } catch {
      // ignore storage errors on boot
    }
    setLoading(false);
    return () => {
      active = false;
    };
  }, []);

  const completeMockLogin = useCallback((foundUser) => {
    const { password, ...safeUser } = foundUser;
    createSessionCookies(safeUser);
    localStorage.setItem(AUTH_STORAGE_KEY, safeUser.id);
    sessionStorage.removeItem(PENDING_2FA_KEY);
    setUser(safeUser);
    setPending2FAUser(null);

    const db = loadDb();
    db.auditLogs = [
      {
        id: `aud_${Date.now()}`,
        userId: safeUser.id,
        actorName: safeUser.name,
        action: 'USER_LOGIN',
        resourceType: 'Session',
        resourceId: safeUser.employeeId,
        ipAddress: '127.0.0.1',
        userAgent: 'STACKYR-Web/1.0',
        timestamp: new Date().toISOString(),
        metadata: `Authenticated as ${safeUser.role} (${safeUser.division}) with session cookie`,
      },
      ...(db.auditLogs || []),
    ];
    saveDb(db);
    return safeUser;
  }, []);

  const start2FA = useCallback((foundUser) => {
    sessionStorage.setItem(PENDING_2FA_KEY, foundUser.id);
    setPending2FAUser(foundUser);
  }, []);

  const cancel2FA = useCallback(() => {
    sessionStorage.removeItem(PENDING_2FA_KEY);
    setPending2FAUser(null);
  }, []);

  const login = useCallback(
    async (email, password) => {
      if (!USE_MOCK_API) {
        try {
          const res = await apiClient.post('/auth/login', { email, password });
          const data = res?.data?.data;
          if (data?.requires2FA) {
            start2FA(data.user);
            return { requires2FA: true, user: data.user };
          }
          sessionStorage.removeItem(PENDING_2FA_KEY);
          try {
            if (data.user?.id) localStorage.setItem(LAST_UID_KEY, data.user.id);
          } catch {}
          setPending2FAUser(null);
          setUser(data.user);
          return { requires2FA: false, user: data.user };
        } catch (err) {
          throw new Error(extractApiError(err, 'Invalid credentials.'));
        }
      }

      const db = loadDb();
      const found = db.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
      if (!found || found.password !== password) {
        db.auditLogs = [
          {
            id: `aud_${Date.now()}`,
            userId: found?.id || 'unknown',
            actorName: email,
            action: 'FAILED_LOGIN',
            resourceType: 'Session',
            resourceId: email,
            ipAddress: '127.0.0.1',
            userAgent: 'STACKYR-Web/1.0',
            timestamp: new Date().toISOString(),
            metadata: 'Invalid email or password attempt',
          },
          ...(db.auditLogs || []),
        ];
        saveDb(db);
        throw new Error('Invalid credentials. Use password123 for demo accounts.');
      }
      if (found.status === 'SUSPENDED' || found.status === 'INACTIVE') {
        throw new Error(`Account is currently ${found.status}. Contact Founder or HR.`);
      }
      const requires2FA = found.twoFactorEnabled || found.role === ROLES.FOUNDER || found.role === ROLES.PAYOUT;
      if (requires2FA) {
        start2FA(found);
        return { requires2FA: true, user: found };
      }
      const loggedIn = completeMockLogin(found);
      return { requires2FA: false, user: loggedIn };
    },
    [completeMockLogin, start2FA]
  );

  const verify2FA = useCallback(
    async (code) => {
      if (!pending2FAUser) throw new Error('No pending 2FA session.');

      if (!USE_MOCK_API) {
        try {
          const res = await apiClient.post('/auth/2fa/verify', { code: String(code || '').trim() });
          const verifiedUser = res?.data?.data?.user;
          sessionStorage.removeItem(PENDING_2FA_KEY);
          try {
            if (verifiedUser?.id) localStorage.setItem(LAST_UID_KEY, verifiedUser.id);
          } catch {}
          setPending2FAUser(null);
          setUser(verifiedUser);
          return verifiedUser;
        } catch (err) {
          throw new Error(extractApiError(err, 'Invalid 6-digit TOTP verification code.'));
        }
      }

      if (!/^\d{6}$/.test(String(code || '').trim())) {
        throw new Error('Enter a valid 6-digit TOTP authenticator code (e.g. 123456).');
      }
      return completeMockLogin(pending2FAUser);
    },
    [pending2FAUser, completeMockLogin]
  );

  const quickLoginDemo = useCallback(
    async (userId, bypass2FA = false) => {
      if (!USE_MOCK_API) {
        const email = DEMO_EMAIL_BY_ID[userId];
        if (!email) throw new Error('Demo user not found.');
        return login(email, 'password123');
      }

      const db = loadDb();
      const found = db.users.find((u) => u.id === userId);
      if (!found) throw new Error('Demo user not found.');
      const requires2FA = !bypass2FA && (found.twoFactorEnabled || found.role === ROLES.FOUNDER || found.role === ROLES.PAYOUT);
      if (requires2FA) {
        start2FA(found);
        return { requires2FA: true };
      }
      const loggedIn = completeMockLogin(found);
      return { requires2FA: false, user: loggedIn };
    },
    [completeMockLogin, login, start2FA]
  );

  const logout = useCallback(async () => {
    if (!USE_MOCK_API) {
      try {
        await apiClient.post('/auth/logout');
      } catch {
        // clear client state regardless
      }
    }
    setUser(null);
    setPending2FAUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(LAST_UID_KEY);
    sessionStorage.removeItem(PENDING_2FA_KEY);
    clearSessionCookies();
  }, []);

  const refreshCurrentUser = useCallback(async () => {
    if (!user) return;
    if (!USE_MOCK_API) {
      try {
        const res = await apiClient.get('/auth/me');
        const me = res?.data?.data?.user;
        if (me) setUser(me);
      } catch {
        // ignore
      }
      return;
    }
    const db = loadDb();
    const found = db.users.find((u) => u.id === user.id);
    if (found) {
      const { password, ...safe } = found;
      setUser(safe);
    }
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        pending2FAUser,
        loading,
        login,
        verify2FA,
        quickLoginDemo,
        logout,
        refreshCurrentUser,
        setPending2FAUser: cancel2FA,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
