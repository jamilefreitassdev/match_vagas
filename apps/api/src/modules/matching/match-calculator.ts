import { Injectable } from '@nestjs/common';
import { SENIORITY_LEVELS, type Seniority } from '../skills/skill-extractor.js';

export interface MatchableJob {
  skills: string[];
  optionalSkills: string[];
  seniority: Seniority | null;
}

export interface Candidate {
  skills: string[];
  seniority: Seniority | null;
}

export type SeniorityFit = 'match' | 'above' | 'below' | 'unknown';

export interface MatchResult {
  score: number | null;
  matchedSkills: string[];
  missingSkills: string[];
  matchedOptionalSkills: string[];
  missingOptionalSkills: string[];
  seniorityFit: SeniorityFit;
}

export const REQUIRED_WEIGHT = 1;
export const OPTIONAL_WEIGHT = 0.35;

const SENIORITY_PENALTY: Record<number, number> = { 1: 0.9, 2: 0.75 };
const MAX_SENIORITY_PENALTY = 0.6;

@Injectable()
export class MatchCalculator {
  calculate(job: MatchableJob, candidate: Candidate): MatchResult {
    const owned = new Set(candidate.skills);
    const [matchedSkills, missingSkills] = partition(job.skills, owned);
    const [matchedOptionalSkills, missingOptionalSkills] = partition(
      job.optionalSkills,
      owned,
    );

    const total =
      job.skills.length * REQUIRED_WEIGHT +
      job.optionalSkills.length * OPTIONAL_WEIGHT;
    const gap = seniorityGap(job.seniority, candidate.seniority);

    const result = {
      matchedSkills,
      missingSkills,
      matchedOptionalSkills,
      missingOptionalSkills,
      seniorityFit: toFit(gap),
    };

    if (total === 0) return { ...result, score: null };

    const earned =
      matchedSkills.length * REQUIRED_WEIGHT +
      matchedOptionalSkills.length * OPTIONAL_WEIGHT;
    const penalty =
      gap !== null && gap > 0
        ? (SENIORITY_PENALTY[gap] ?? MAX_SENIORITY_PENALTY)
        : 1;

    return { ...result, score: Math.round((earned / total) * penalty * 100) };
  }
}

function partition(skills: string[], owned: Set<string>): [string[], string[]] {
  const matched: string[] = [];
  const missing: string[] = [];
  for (const skill of skills)
    (owned.has(skill) ? matched : missing).push(skill);
  return [matched, missing];
}

function seniorityGap(
  job: Seniority | null,
  candidate: Seniority | null,
): number | null {
  if (!job || !candidate) return null;
  return SENIORITY_LEVELS.indexOf(job) - SENIORITY_LEVELS.indexOf(candidate);
}

function toFit(gap: number | null): SeniorityFit {
  if (gap === null) return 'unknown';
  if (gap === 0) return 'match';
  return gap > 0 ? 'above' : 'below';
}
