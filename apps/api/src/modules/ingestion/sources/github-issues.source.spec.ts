import type { HttpClient } from '../../../common/http/http-client.js';
import { GitHubIssuesSource } from './github-issues.source.js';

function sourceReturning(payload: unknown, token?: string) {
  const getJson = vi.fn().mockResolvedValue(payload);
  const http = { getJson } as unknown as HttpClient;
  return {
    source: new GitHubIssuesSource(
      'backend-br',
      'backend-br/vagas',
      http,
      token,
    ),
    getJson,
  };
}

describe('GitHubIssuesSource', () => {
  it('converte issues em vagas e ignora pull requests e itens inválidos', async () => {
    const { source } = sourceReturning([
      {
        id: 1,
        title: '[São Paulo] Desenvolvedora Node.js Júnior na Acme',
        html_url: 'https://github.com/backend-br/vagas/issues/1',
        body: '## Requisitos\n- Node.js',
        created_at: '2026-12-01T10:00:00Z',
        labels: [{ name: 'Remoto' }, { name: 'Júnior' }],
      },
      {
        id: 2,
        title: 'PR',
        html_url: 'https://github.com/backend-br/vagas/pull/2',
        created_at: '2026-12-01T10:00:00Z',
        pull_request: {},
      },
      {
        id: 3,
        title: 'Sem URL',
        html_url: 'javascript:alert(1)',
        created_at: '2026-12-01',
      },
    ]);

    const jobs = await source.fetchJobs();

    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      externalId: '1',
      title: 'Desenvolvedora Node.js Júnior na Acme',
      company: 'Acme',
      location: 'São Paulo',
      remote: true,
      descriptionFormat: 'markdown',
      tags: ['Remoto', 'Júnior'],
    });
  });

  it('remove emojis e símbolos do início dos rótulos', async () => {
    const { source } = sourceReturning([
      {
        id: 10,
        title: '[Remoto] Pessoa Desenvolvedora React Sênior na Exemplo Tech',
        html_url: 'https://github.com/react-brasil/vagas/issues/10',
        body: 'Vaga fictícia',
        created_at: '2026-12-10T12:00:00Z',
        labels: [
          { name: '🏢 Remoto' },
          { name: '⚖️ PJ' },
          { name: '👴 Senior' },
          { name: '🔥' },
        ],
      },
    ]);

    const [job] = await source.fetchJobs();

    expect(job).toMatchObject({
      title: 'Pessoa Desenvolvedora React Sênior na Exemplo Tech',
      company: 'Exemplo Tech',
      location: 'Remoto',
      remote: true,
      tags: ['Remoto', 'PJ', 'Senior'],
    });
  });

  it.each([
    ['🏢 Remoto', 'Remoto'],
    ['⚖️ CLT', 'CLT'],
    ['.NET', '.NET'],
    ['C#', 'C#'],
    ['  Java  ', 'Java'],
  ])('limpa o rótulo "%s"', (label, expected) => {
    expect(GitHubIssuesSource.cleanLabel(label)).toBe(expected);
  });

  it('envia o token apenas quando configurado', async () => {
    const { source, getJson } = sourceReturning([], 'secreto');
    await source.fetchJobs();
    expect(getJson.mock.calls[0][1].headers.Authorization).toBe(
      'Bearer secreto',
    );
  });

  it.each([
    ['Dev Backend @ Empresa X', 'Empresa X'],
    ['Backend Developer at Globex - Remote', 'Globex'],
    ['Vaga de Backend', 'Não informado'],
  ])('extrai empresa de "%s"', (title, company) => {
    expect(GitHubIssuesSource.guessCompany(title)).toBe(company);
  });
});
