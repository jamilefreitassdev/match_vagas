import { z } from 'zod';

export interface RawJob {
  externalId: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  url: string;
  description: string;
  descriptionFormat: 'html' | 'markdown';
  publishedAt: Date;
  tags: string[];
}

export interface JobSource {
  readonly name: string;
  fetchJobs(): Promise<RawJob[]>;
}

export const JOB_SOURCES = Symbol('JOB_SOURCES');

export const safeUrl = z.url({ protocol: /^https?$/ }).max(2048);

export function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}
