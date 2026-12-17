import { createContext } from 'react';
import type { User } from '../api/types';

export type LoginOutcome = { status: 'signed-in' } | { status: 'two-factor'; challengeToken: string };

export interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginOutcome>;
  completeTwoFactor: (challengeToken: string, code: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<string>;
  logout: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);
