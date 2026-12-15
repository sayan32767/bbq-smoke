import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ loading: true, admin: false });
  const authRef = useRef(auth);
  authRef.current = auth;

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/session', { credentials: 'same-origin' });
      const data = await response.json();
      setAuth({ loading: false, admin: Boolean(data.authenticated) });
    } catch {
      setAuth({ loading: false, admin: false });
    }
  }, []);

  useEffect(() => {
    refresh();
    const onExpired = () => setAuth({ loading: false, admin: false });
    window.addEventListener('bbq-auth-expired', onExpired);
    const onFocus = () => { if (authRef.current.admin) refresh(); };
    window.addEventListener('focus', onFocus);
    return () => {
      window.removeEventListener('bbq-auth-expired', onExpired);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const login = useCallback(async (passcode) => {
    await api('/api/admin/login', { method: 'POST', body: { passcode } });
    setAuth({ loading: false, admin: true });
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/api/admin/logout', { method: 'POST' });
    } finally {
      setAuth({ loading: false, admin: false });
    }
  }, []);

  const value = useMemo(() => ({ ...auth, login, logout, refresh }), [auth, login, logout, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
