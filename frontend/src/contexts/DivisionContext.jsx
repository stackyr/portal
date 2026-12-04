import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DIVISIONS, getAllowedDivisions } from '../utils/permissions';
import { useAuth } from './AuthContext';

const DivisionContext = createContext(null);

export function DivisionProvider({ children }) {
  const { user } = useAuth();
  const allowedDivisions = useMemo(() => getAllowedDivisions(user), [user]);
  const [division, setDivisionState] = useState(DIVISIONS.ALL);

  useEffect(() => {
    if (!user) return;
    const saved = localStorage.getItem(`stackyr_div_${user.id}`);
    if (saved && allowedDivisions.includes(saved)) {
      setDivisionState(saved);
    } else if (allowedDivisions.includes(DIVISIONS.ALL)) {
      setDivisionState(DIVISIONS.ALL);
    } else if (allowedDivisions.length > 0) {
      setDivisionState(allowedDivisions[0]);
    }
  }, [user, allowedDivisions]);

  const setDivision = (next) => {
    if (!allowedDivisions.includes(next)) return false;
    setDivisionState(next);
    if (user) {
      localStorage.setItem(`stackyr_div_${user.id}`, next);
    }
    return true;
  };

  return (
    <DivisionContext.Provider value={{ division, setDivision, allowedDivisions }}>
      {children}
    </DivisionContext.Provider>
  );
}

export function useDivision() {
  const ctx = useContext(DivisionContext);
  if (!ctx) throw new Error('useDivision must be used within DivisionProvider');
  return ctx;
}
