import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onSessionChange, refreshSession, setSession } from '../api/client';
import { api } from '../api/endpoints';
import type { User } from '../api/types';
import { AuthContext } from './context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSessionChange((session) => setUser(session?.user ?? null));
    void refreshSession().finally(() => setLoading(false));
    return unsubscribe;
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setSession(await api.login({ email, password }));
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    setSession(await api.register({ name, email, password }));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setSession(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
