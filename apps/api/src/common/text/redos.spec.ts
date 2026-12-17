import { GitHubIssuesSource } from '../../modules/ingestion/sources/github-issues.source.js';
import { SkillExtractor } from '../../modules/skills/skill-extractor.js';
import { htmlToText } from './html-to-text.js';
import { markdownToText } from './markdown-to-text.js';

const LIMIT_MS = 500;

function timed(fn: () => unknown): number {
  const start = performance.now();
  fn();
  return performance.now() - start;
}

describe('entradas maliciosas (ReDoS)', () => {
  const payloads: [string, string][] = [
    ['negrito sem fechamento', '**a'.repeat(15_000)],
    ['colchetes sem fechamento', '['.repeat(40_000)],
    ['links quebrados', '[a]('.repeat(10_000)],
    ['comentários sem fechamento', '<!--'.repeat(10_000)],
    ['tags sem fechamento', '<p'.repeat(20_000)],
    ['imagens quebradas', '![a]('.repeat(8_000)],
  ];

  it.each(payloads)(
    'markdownToText processa %s rapidamente',
    (_case, payload) => {
      expect(timed(() => markdownToText(payload))).toBeLessThan(LIMIT_MS);
    },
  );

  it.each(payloads)('htmlToText processa %s rapidamente', (_case, payload) => {
    expect(timed(() => htmlToText(payload))).toBeLessThan(LIMIT_MS);
  });

  it('extrai skills de textos enormes sem travar', () => {
    const extractor = new SkillExtractor();
    const text = 'react node.js c# '.repeat(10_000) + 'a'.repeat(100_000);
    expect(timed(() => extractor.extractWeighted(text, text))).toBeLessThan(
      LIMIT_MS * 2,
    );
  });

  it('extrai empresa de títulos patológicos sem travar', () => {
    const title = ` na ${'a '.repeat(5_000)}@`;
    expect(timed(() => GitHubIssuesSource.guessCompany(title))).toBeLessThan(
      LIMIT_MS,
    );
  });
});
