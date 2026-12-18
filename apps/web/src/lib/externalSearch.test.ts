import { buildSearchTerms, externalSearchLinks } from './externalSearch';

function byName(terms: string): Record<'LinkedIn' | 'Gupy' | 'InfoJobs', URL> {
  const [linkedin, gupy, infojobs] = externalSearchLinks(terms);
  expect([linkedin?.name, gupy?.name, infojobs?.name]).toEqual(['LinkedIn', 'Gupy', 'InfoJobs']);
  return {
    LinkedIn: new URL(linkedin!.url),
    Gupy: new URL(gupy!.url),
    InfoJobs: new URL(infojobs!.url),
  };
}

describe('buildSearchTerms', () => {
  it('junta busca e stack, ignorando vazios e espaços extras', () => {
    expect(buildSearchTerms(['  dev   backend ', undefined, '', 'Node.js', 'PostgreSQL'])).toBe(
      'dev backend Node.js PostgreSQL',
    );
  });

  it('limita o tamanho dos termos', () => {
    expect(buildSearchTerms(['a'.repeat(300)])).toHaveLength(100);
  });
});

describe('externalSearchLinks', () => {
  it('monta as buscas com os termos codificados', () => {
    const links = byName('desenvolvedor java & c#');

    expect(links.LinkedIn.searchParams.get('keywords')).toBe('desenvolvedor java & c#');
    expect(links.LinkedIn.searchParams.get('location')).toBe('Brasil');
    expect(links.LinkedIn.searchParams.get('geoId')).toBe('106057199');
    expect(links.LinkedIn.searchParams.has('c#')).toBe(false);
    expect(links.Gupy.pathname).toBe('/job-search/term=desenvolvedor%20java%20%26%20c%23');
    expect(links.Gupy.hash).toBe('');
    expect(links.InfoJobs.searchParams.get('palabra')).toBe('desenvolvedor java & c#');
  });

  it.each([
    '<script>alert(1)</script>',
    '"><img src=x onerror=alert(1)>',
    'javascript:alert(1)',
    '../../admin?x=1#y',
    '//evil.example/path',
  ])('mantém entrada maliciosa dentro do parâmetro: %s', (terms) => {
    const links = byName(terms);

    expect(links.LinkedIn.searchParams.get('keywords')).toBe(terms);
    expect(links.InfoJobs.searchParams.get('palabra')).toBe(terms);
    expect(decodeURIComponent(links.Gupy.pathname)).toBe(`/job-search/term=${terms}`);
    expect(links.Gupy.search).toBe('');
    expect(links.Gupy.hash).toBe('');
    for (const url of Object.values(links)) {
      expect(url.protocol).toBe('https:');
      expect(url.href).not.toMatch(/[<>"\s]/);
    }
  });

  it('usa sempre os mesmos hosts, com https', () => {
    for (const terms of ['', 'react', '//evil.example', 'https://evil.example']) {
      const hosts = externalSearchLinks(terms).map((link) => new URL(link.url).host);
      expect(hosts).toEqual(['www.linkedin.com', 'portal.gupy.io', 'www.infojobs.com.br']);
    }
  });

  it('sem termos, abre a busca geral de cada site', () => {
    const links = byName('');
    expect(links.LinkedIn.searchParams.has('keywords')).toBe(false);
    expect(links.Gupy.pathname).toBe('/job-search/');
    expect(links.InfoJobs.searchParams.has('palabra')).toBe(false);
  });
});
