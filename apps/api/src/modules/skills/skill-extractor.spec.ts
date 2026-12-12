import { SkillExtractor } from './skill-extractor.js';

describe('SkillExtractor', () => {
  const extractor = new SkillExtractor();

  describe('extract', () => {
    it('reconhece aliases com pontuação e acentos', () => {
      const skills = extractor.extract(
        'Experiência com Node.js, C#, .NET Core, React.js e Microsserviços',
      );
      expect(skills).toEqual(
        expect.arrayContaining([
          'nodejs',
          'csharp',
          'dotnet',
          'react',
          'microservices',
        ]),
      );
    });

    it('não confunde Java com JavaScript', () => {
      expect(extractor.extract('Vaga para JavaScript')).not.toContain('java');
      expect(extractor.extract('Vaga para Java')).toContain('java');
    });

    it('não confunde React com React Native', () => {
      const skills = extractor.extract('Desenvolvedor React Native');
      expect(skills).toContain('react-native');
    });

    it('exige a grafia exata para aliases ambíguos', () => {
      expect(
        extractor.extract('the rest of the team will express ideas'),
      ).toEqual([]);
      expect(extractor.extract('APIs REST com Express')).toEqual(
        expect.arrayContaining(['rest', 'express']),
      );
    });

    it('ignora palavras que só contêm o alias', () => {
      expect(
        extractor.extract('gostaria de trabalhar com notícias'),
      ).not.toContain('ios');
    });
  });

  describe('extractWeighted', () => {
    it('separa skills obrigatórias e diferenciais', () => {
      const description = [
        'Requisitos:',
        '- TypeScript e PostgreSQL',
        '',
        'Diferenciais:',
        '- Docker e AWS',
        '- TypeScript avançado',
      ].join('\n');

      const result = extractor.extractWeighted(
        'Desenvolvedora Backend Node.js',
        description,
      );

      expect(result.required).toEqual(
        expect.arrayContaining(['nodejs', 'typescript', 'postgresql']),
      );
      expect(result.optional).toEqual(
        expect.arrayContaining(['docker', 'aws']),
      );
      expect(result.optional).not.toContain('typescript');
    });
  });

  describe('detectSeniority', () => {
    it.each([
      ['Estágio em desenvolvimento', 'intern'],
      ['Desenvolvedor Júnior', 'junior'],
      ['Dev Pleno React', 'mid'],
      ['Senior Software Engineer', 'senior'],
      ['Tech Lead Backend', 'lead'],
      ['Desenvolvedor Backend', null],
    ])('%s → %s', (title, expected) => {
      expect(extractor.detectSeniority(title)).toBe(expected);
    });
  });
});
