import {
  expandSkills,
  SKILL_CATALOG,
  SKILL_IDS,
  SKILL_IMPLICATIONS,
} from './skill-catalog.js';

describe('skill catalog', () => {
  it('tem ids únicos', () => {
    expect(SKILL_IDS.size).toBe(SKILL_CATALOG.length);
  });

  it('só referencia skills existentes nas implicações', () => {
    for (const [skill, implied] of Object.entries(SKILL_IMPLICATIONS)) {
      expect(SKILL_IDS.has(skill)).toBe(true);
      for (const id of implied) expect(SKILL_IDS.has(id)).toBe(true);
    }
  });

  it('expande implicações de forma transitiva', () => {
    expect(expandSkills(['nestjs', 'jest']).sort()).toEqual(
      [
        'javascript',
        'jest',
        'nestjs',
        'nodejs',
        'typescript',
        'unit-testing',
      ].sort(),
    );
  });
});
