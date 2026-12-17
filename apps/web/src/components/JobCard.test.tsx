import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { JobSummary } from '../api/types';
import { JobCard } from './JobCard';

const job: JobSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  source: 'teste',
  title: '<img src=x onerror=alert(1)>Dev React',
  company: '<script>alert(1)</script>',
  location: null,
  remote: true,
  url: 'javascript:alert(1)',
  skills: [],
  optionalSkills: [],
  seniority: 'junior',
  publishedAt: '2026-12-01T00:00:00.000Z',
};

describe('JobCard', () => {
  it('mostra dados da vaga como texto, sem executar HTML', () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]'));
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <JobCard job={job} />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByText('<img src=x onerror=alert(1)>Dev React')).toBeInTheDocument();
    expect(container.querySelector('img, script')).toBeNull();
    expect(screen.getByRole('link')).toHaveAttribute('href', `/vagas/${job.id}`);
  });
});
