import { Injectable } from '@nestjs/common';
import {
  escapeRegExp,
  normalizeForSearch,
} from '../../common/text/normalize.js';
import { SKILL_CATALOG, type SkillDefinition } from './skill-catalog.js';

export type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'lead';

export const SENIORITY_LEVELS: readonly Seniority[] = [
  'intern',
  'junior',
  'mid',
  'senior',
  'lead',
];

export interface WeightedSkills {
  required: string[];
  optional: string[];
}

const MAX_INPUT_LENGTH = 50_000;
const BOUNDARY_BEFORE = '(?<![A-Za-z0-9+#.])';
const BOUNDARY_AFTER = '(?![A-Za-z0-9+#]|\\.[A-Za-z0-9])';

const OPTIONAL_SECTION_MARKERS = [
  'diferencia',
  'desejave',
  'sera um plus',
  'nice to have',
  'nice-to-have',
  'bonus points',
  'pluses',
  'is a plus',
  'would be a plus',
  'preferred qualifications',
];

const REQUIRED_SECTION_MARKERS = [
  'requisitos',
  'requirements',
  'obrigatorio',
  'must have',
  'what we expect',
  'o que esperamos',
  'responsabilidades',
  'responsibilities',
];

const SENIORITY_PATTERNS: ReadonlyArray<[Seniority, RegExp]> = [
  ['intern', /\b(estagio|estagiari[oa]|intern(ship)?|trainee)\b/],
  [
    'lead',
    /\b(tech lead|lider tecnic[oa]|staff engineer|principal engineer|head of engineering)\b/,
  ],
  ['senior', /\b(senior|sr|especialista)\b/],
  ['mid', /\b(pleno|mid[- ]level|intermediate)\b/],
  ['junior', /\b(junior|jr|entry[- ]level|iniciante)\b/],
];

interface CompiledSkill {
  id: string;
  insensitive: RegExp | null;
  exactCase: RegExp | null;
}

interface PreparedText {
  normalized: string;
  original: string;
}

function buildPattern(aliases: string[], normalize: boolean): RegExp | null {
  if (aliases.length === 0) return null;
  const alternatives = [...aliases]
    .sort((a, b) => b.length - a.length)
    .map((alias) => (normalize ? normalizeForSearch(alias) : alias))
    .map((alias) => escapeRegExp(alias).replace(/ /g, '[\\s-]+'))
    .join('|');
  return new RegExp(`${BOUNDARY_BEFORE}(?:${alternatives})${BOUNDARY_AFTER}`);
}

function compileSkill(skill: SkillDefinition): CompiledSkill {
  return {
    id: skill.id,
    insensitive: buildPattern(skill.aliases, true),
    exactCase: buildPattern(skill.exactCaseAliases ?? [], false),
  };
}

@Injectable()
export class SkillExtractor {
  private readonly skills: readonly CompiledSkill[] =
    SKILL_CATALOG.map(compileSkill);

  extract(text: string): string[] {
    const prepared = this.prepare(text);
    return this.skills
      .filter((skill) => this.matches(skill, prepared))
      .map((skill) => skill.id);
  }

  extractWeighted(title: string, description: string): WeightedSkills {
    const preparedTitle = this.prepare(title);
    const { requiredText, optionalText } = this.splitSections(
      description.slice(0, MAX_INPUT_LENGTH),
    );
    const preparedRequired = this.prepare(requiredText);
    const preparedOptional = this.prepare(optionalText);

    const required: string[] = [];
    const optional: string[] = [];

    for (const skill of this.skills) {
      if (
        this.matches(skill, preparedTitle) ||
        this.matches(skill, preparedRequired)
      ) {
        required.push(skill.id);
      } else if (this.matches(skill, preparedOptional)) {
        optional.push(skill.id);
      }
    }

    return { required, optional };
  }

  detectSeniority(text: string): Seniority | null {
    const { normalized } = this.prepare(text);
    for (const [level, pattern] of SENIORITY_PATTERNS) {
      if (pattern.test(normalized)) return level;
    }
    return null;
  }

  private matches(skill: CompiledSkill, text: PreparedText): boolean {
    return (
      (skill.insensitive?.test(text.normalized) ?? false) ||
      (skill.exactCase?.test(text.original) ?? false)
    );
  }

  private prepare(text: string): PreparedText {
    const original = text.slice(0, MAX_INPUT_LENGTH);
    return { original, normalized: normalizeForSearch(original) };
  }

  private splitSections(text: string): {
    requiredText: string;
    optionalText: string;
  } {
    const required: string[] = [];
    const optional: string[] = [];
    let inOptional = false;

    for (const line of text.split('\n')) {
      const heading = normalizeForSearch(line);
      if (heading.length < 80) {
        if (
          OPTIONAL_SECTION_MARKERS.some((marker) => heading.includes(marker))
        ) {
          inOptional = true;
        } else if (
          REQUIRED_SECTION_MARKERS.some((marker) => heading.includes(marker))
        ) {
          inOptional = false;
        }
      }
      (inOptional ? optional : required).push(line);
    }

    return {
      requiredText: required.join('\n'),
      optionalText: optional.join('\n'),
    };
  }
}
