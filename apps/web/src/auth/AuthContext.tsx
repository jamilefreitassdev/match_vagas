import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { onSessionChange, refreshSession, setSession } from '../api/client';
import { api } from '../api/endpoints';
import type { User } from '../api/types';
import { AuthContext, type LoginOutcome } from './context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSessionChange((session) => setUser(session?.user ?? null));
    void refreshSession().finally(() => setLoading(false));
    return unsubscribe;
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<LoginOutcome> => {
    const response = await api.login({ email, password });
    if ('twoFactorRequired' in response) {
      return { status: 'two-factor', challengeToken: response.challengeToken };
    }
    setSession(response);
    return { status: 'signed-in' };
  }, []);

  const completeTwoFactor = useCallback(async (challengeToken: string, code: string) => {
    setSession(await api.twoFactorLogin({ challengeToken, code }));
  }, []);

  const register = useCallback(async (name: string, email: string, password: string) => {
    const { message } = await api.register({ name, email, password });
    return message;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } finally {
      setSession(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, completeTwoFactor, register, logout }),
    [user, loading, login, completeTwoFactor, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
