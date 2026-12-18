import { render, screen } from '@testing-library/react';
import { ExternalSearchLinks } from './ExternalSearchLinks';

describe('ExternalSearchLinks', () => {
  it('abre os sites em nova aba sem expor a página de origem', () => {
    render(<ExternalSearchLinks terms="react" />);

    const links = screen.getAllByRole('link');
    expect(links.map((link) => link.textContent)).toEqual([
      expect.stringContaining('LinkedIn'),
      expect.stringContaining('Gupy'),
      expect.stringContaining('InfoJobs'),
    ]);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAccessibleName(/site externo, abre em nova aba/);
      expect(link.getAttribute('href')).toMatch(/^https:\/\//);
    }
  });

  it('mostra os termos como texto, sem interpretar HTML', () => {
    const { container } = render(<ExternalSearchLinks terms={'<img src=x onerror=alert(1)>'} />);

    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});
