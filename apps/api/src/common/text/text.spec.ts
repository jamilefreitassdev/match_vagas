import { htmlToText } from './html-to-text.js';
import { markdownToText } from './markdown-to-text.js';
import { escapeLikePattern, normalizeForSearch } from './normalize.js';

describe('htmlToText', () => {
  it('remove scripts, atributos e tags preservando quebras de linha', () => {
    const html =
      '<p>Olá &amp; bem-vindo</p><script>alert(1)</script><img src=x onerror=alert(1)><ul><li>React</li><li>Node</li></ul>';
    expect(htmlToText(html)).toBe('Olá & bem-vindo\n\nReact\nNode');
  });

  it('respeita o tamanho máximo', () => {
    expect(htmlToText('a'.repeat(100), 10)).toHaveLength(10);
  });

  it('remove caracteres nulos', () => {
    expect(htmlToText('a\0b')).toBe('ab');
  });
});

describe('markdownToText', () => {
  it('converte markdown em texto mantendo C# e links', () => {
    const markdown =
      '## Requisitos\n- **C#** e `SQL`\n- [Site](https://example.com)';
    expect(markdownToText(markdown)).toBe(
      'Requisitos\n- C# e SQL\n- Site (https://example.com)',
    );
  });
});

describe('normalize', () => {
  it('remove acentos e coloca em minúsculas', () => {
    expect(normalizeForSearch('Microsserviços SÊNIOR')).toBe(
      'microsservicos senior',
    );
  });

  it('escapa curingas do LIKE', () => {
    expect(escapeLikePattern('100%_\\')).toBe('100\\%\\_\\\\');
  });
});
