import { MatchCalculator } from './match-calculator.js';

describe('MatchCalculator', () => {
  const calculator = new MatchCalculator();

  it('dá 100 quando a pessoa tem todas as skills', () => {
    const result = calculator.calculate(
      { skills: ['react', 'typescript'], optionalSkills: [], seniority: null },
      { skills: ['react', 'typescript', 'nodejs'], seniority: null },
    );
    expect(result.score).toBe(100);
    expect(result.missingSkills).toEqual([]);
  });

  it('pondera diferenciais com peso menor que requisitos', () => {
    const job = {
      skills: ['react', 'typescript'],
      optionalSkills: ['docker'],
      seniority: null,
    };

    const onlyOptional = calculator.calculate(job, {
      skills: ['docker'],
      seniority: null,
    });
    const oneRequired = calculator.calculate(job, {
      skills: ['react'],
      seniority: null,
    });

    expect(onlyOptional.score).toBe(15);
    expect(oneRequired.score).toBe(43);
    expect(oneRequired.missingSkills).toEqual(['typescript']);
    expect(oneRequired.missingOptionalSkills).toEqual(['docker']);
  });

  it('retorna score nulo quando a vaga não tem skills reconhecidas', () => {
    const result = calculator.calculate(
      { skills: [], optionalSkills: [], seniority: 'junior' },
      { skills: ['react'], seniority: 'junior' },
    );
    expect(result.score).toBeNull();
    expect(result.seniorityFit).toBe('match');
  });

  it('penaliza vagas acima da senioridade da pessoa', () => {
    const job = {
      skills: ['react'],
      optionalSkills: [],
      seniority: 'senior' as const,
    };

    expect(
      calculator.calculate(job, { skills: ['react'], seniority: 'mid' }).score,
    ).toBe(90);
    expect(
      calculator.calculate(job, { skills: ['react'], seniority: 'junior' })
        .score,
    ).toBe(75);
    expect(
      calculator.calculate(job, { skills: ['react'], seniority: 'intern' })
        .score,
    ).toBe(60);
    expect(
      calculator.calculate(job, { skills: ['react'], seniority: 'lead' }),
    ).toMatchObject({
      score: 100,
      seniorityFit: 'below',
    });
  });
});
