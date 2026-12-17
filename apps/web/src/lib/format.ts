import type { JobSummary, Seniority, SeniorityFit } from '../api/types';

export const SENIORITY_LABELS: Record<Seniority, string> = {
  intern: 'Estágio',
  junior: 'Júnior',
  mid: 'Pleno',
  senior: 'Sênior',
  lead: 'Liderança',
};

export const SENIORITY_FIT_LABELS: Record<SeniorityFit, string> = {
  match: 'Senioridade compatível',
  above: 'Vaga acima da sua senioridade',
  below: 'Vaga abaixo da sua senioridade',
  unknown: 'Senioridade não identificada',
};

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' });

export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

export function safeExternalUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}

export function describeJob(job: Pick<JobSummary, 'company' | 'location' | 'remote' | 'seniority'>): string {
  const parts = [job.company];
  if (job.location) parts.push(job.location);
  if (job.remote && !/remot/i.test(job.location ?? '')) parts.push('Remoto');
  if (job.seniority) parts.push(SENIORITY_LABELS[job.seniority]);
  return parts.join(' · ');
}

export function safeRedirectPath(path: unknown, fallback = '/compatibilidade'): string {
  if (typeof path !== 'string') return fallback;
  return /^\/(?![/\\])[^\s]*$/.test(path) ? path : fallback;
}
