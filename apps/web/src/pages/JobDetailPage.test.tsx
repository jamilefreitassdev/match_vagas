import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext, type AuthState } from '../auth/context';
import { JobDetailPage } from './JobDetailPage';

const auth: AuthState = {
  user: null,
  loading: false,
  login: vi.fn(),
  completeTwoFactor: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
};

function renderWithJob(url: string) {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = String(input);
    const body = path.startsWith('/api/jobs/')
      ? {
          id: 'abc',
          source: 'teste',
          title: 'Dev',
          company: 'Acme',
          location: null,
          remote: false,
          url,
          description: '<script>alert(1)</script>Descrição',
          skills: [],
          optionalSkills: [],
          seniority: null,
          publishedAt: '2026-12-01T00:00:00.000Z',
        }
      : [];
    return new Response(JSON.stringify(body), { status: 200 });
  });

  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/vagas/abc']}>
          <Routes>
            <Route path="/vagas/:id" element={<JobDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('JobDetailPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('não cria link para URLs perigosas', async () => {
    const { container } = renderWithJob('javascript:alert(1)');
    await screen.findByText('Dev');
    expect(screen.queryByText('Ver vaga original')).toBeNull();
    expect(container.querySelector('script')).toBeNull();
    expect(screen.getByText('<script>alert(1)</script>Descrição')).toBeInTheDocument();
  });

  it('abre a vaga original em nova aba sem expor a página', async () => {
    renderWithJob('https://example.com/vaga');
    const link = await screen.findByText('Ver vaga original');
    expect(link).toHaveAttribute('href', 'https://example.com/vaga');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.getAttribute('rel')).toContain('noreferrer');
  });
});
