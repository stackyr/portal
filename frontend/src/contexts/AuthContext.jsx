import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { loadDb, saveDb } from '../services/mockDb';
import { ROLES } from '../utils/permissions';
import {
  clearSessionCookies,
  createSessionCookies,
  getCookie,
} from '../utils/cookies';

const AUTH_STORAGE_KEY = 'stackyr_session_v1';
const PENDING_2FA_KEY = 'stackyr_pending_2fa_uid';
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [pending2FAUser, setPending2FAUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    try {
      const db = loadDb();
      // Restore session from cookie first, fallback to localStorage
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
    const timer = setTimeout(() => {
      if (active) setLoading(false);
    }, 650);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const completeLogin = useCallback((foundUser) => {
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
    (email, password) => {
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
      const loggedIn = completeLogin(found);
      return { requires2FA: false, user: loggedIn };
    },
    [completeLogin, start2FA]
  );

  const verify2FA = useCallback(
    (code) => {
      if (!pending2FAUser) throw new Error('No pending 2FA session.');
      if (!/^\d{6}$/.test(String(code || '').trim())) {
        throw new Error('Enter a valid 6-digit TOTP authenticator code (e.g. 123456).');
      }
      return completeLogin(pending2FAUser);
    },
    [pending2FAUser, completeLogin]
  );

  const quickLoginDemo = useCallback(
    (userId, bypass2FA = false) => {
      const db = loadDb();
      const found = db.users.find((u) => u.id === userId);
      if (!found) throw new Error('Demo user not found.');
      const requires2FA = !bypass2FA && (found.twoFactorEnabled || found.role === ROLES.FOUNDER || found.role === ROLES.PAYOUT);
      if (requires2FA) {
        start2FA(found);
        return { requires2FA: true };
      }
      const loggedIn = completeLogin(found);
      return { requires2FA: false, user: loggedIn };
    },
    [completeLogin, start2FA]
  );

  const logout = useCallback(() => {
    setUser(null);
    setPending2FAUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
    sessionStorage.removeItem(PENDING_2FA_KEY);
    clearSessionCookies();
  }, []);

  const refreshCurrentUser = useCallback(() => {
    if (!user) return;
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
