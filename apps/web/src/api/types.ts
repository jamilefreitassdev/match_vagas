export type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'lead';
export type SeniorityFit = 'match' | 'above' | 'below' | 'unknown';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
}

export interface Session {
  user: User;
  accessToken: string;
}

export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challengeToken: string;
}

export type LoginResponse = Session | TwoFactorChallenge;

export interface AcceptedResponse {
  message: string;
}

export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
}

export interface Skill {
  id: string;
  label: string;
  category: string;
}

export interface JobSummary {
  id: string;
  source: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  url: string;
  skills: string[];
  optionalSkills: string[];
  seniority: Seniority | null;
  publishedAt: string;
}

export interface Job extends JobSummary {
  description: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface MatchResult {
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  matchedOptionalSkills: string[];
  missingOptionalSkills: string[];
  seniorityFit: SeniorityFit;
}

export interface JobMatch {
  job: JobSummary;
  match: MatchResult;
}

export interface Resume {
  content: string;
  declaredSkills: string[];
  skills: string[];
  seniority: Seniority | null;
  updatedAt: string;
}

export interface ApiErrorBody {
  statusCode: number;
  message: string | string[];
  code?: string;
}
