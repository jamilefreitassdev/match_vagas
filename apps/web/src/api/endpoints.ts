import { apiRequest } from './client';
import type {
  AcceptedResponse,
  Job,
  JobMatch,
  JobSummary,
  LoginResponse,
  MatchResult,
  Page,
  Resume,
  Seniority,
  Session,
  Skill,
  TwoFactorSetup,
  User,
} from './types';

export interface JobFilters {
  q?: string;
  stack?: string[];
  remote?: boolean;
  seniority?: Seniority;
  page?: number;
}

export interface MatchFilters {
  minScore?: number;
  remote?: boolean;
  page?: number;
}

function toQuery(params: Record<string, string | number | boolean | string[] | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) continue;
    search.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

export const api = {
  register: (body: { name: string; email: string; password: string }) =>
    apiRequest<AcceptedResponse>('/auth/register', { method: 'POST', body }),
  login: (body: { email: string; password: string }) =>
    apiRequest<LoginResponse>('/auth/login', { method: 'POST', body }),
  twoFactorLogin: (body: { challengeToken: string; code: string }) =>
    apiRequest<Session>('/auth/2fa/login', { method: 'POST', body }),
  logout: () => apiRequest<void>('/auth/logout', { method: 'POST' }),
  me: () => apiRequest<User>('/auth/me'),
  deleteAccount: (password: string) => apiRequest<void>('/auth/me', { method: 'DELETE', body: { password } }),

  verifyEmail: (token: string) => apiRequest<void>('/auth/verify-email', { method: 'POST', body: { token } }),
  resendVerification: (email: string) =>
    apiRequest<AcceptedResponse>('/auth/resend-verification', { method: 'POST', body: { email } }),
  forgotPassword: (email: string) =>
    apiRequest<AcceptedResponse>('/auth/forgot-password', { method: 'POST', body: { email } }),
  resetPassword: (body: { token: string; password: string }) =>
    apiRequest<void>('/auth/reset-password', { method: 'POST', body }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    apiRequest<Session>('/auth/change-password', { method: 'POST', body }),
  startTwoFactorSetup: (password: string) =>
    apiRequest<TwoFactorSetup>('/auth/2fa/setup', { method: 'POST', body: { password } }),
  enableTwoFactor: (code: string) =>
    apiRequest<{ recoveryCodes: string[] }>('/auth/2fa/enable', { method: 'POST', body: { code } }),
  disableTwoFactor: (body: { password: string; code: string }) =>
    apiRequest<void>('/auth/2fa/disable', { method: 'POST', body }),

  skills: () => apiRequest<Skill[]>('/skills'),
  jobs: (filters: JobFilters) => apiRequest<Page<JobSummary>>(`/jobs${toQuery({ ...filters })}`),
  job: (id: string) => apiRequest<Job>(`/jobs/${encodeURIComponent(id)}`),
  jobMatch: (id: string) => apiRequest<MatchResult>(`/jobs/${encodeURIComponent(id)}/match`),
  matches: (filters: MatchFilters) => apiRequest<Page<JobMatch>>(`/me/matches${toQuery({ ...filters })}`),

  resume: () => apiRequest<Resume>('/me/resume'),
  saveResume: (body: { content: string; skills: string[]; seniority?: Seniority }) =>
    apiRequest<Resume>('/me/resume', { method: 'PUT', body }),
  deleteResume: () => apiRequest<void>('/me/resume', { method: 'DELETE' }),
};
