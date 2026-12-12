import { render, screen } from '@testing-library/react';
import { ScoreBadge } from './ScoreBadge';

describe('ScoreBadge', () => {
  it.each([
    [85, 'score-high'],
    [55, 'score-mid'],
    [10, 'score-low'],
  ])('mostra %i%% com a cor certa', (score, className) => {
    render(<ScoreBadge score={score} />);
    expect(screen.getByLabelText(`Compatibilidade de ${score}%`)).toHaveClass(className);
  });

  it('mostra traço quando não há score', () => {
    render(<ScoreBadge score={null} />);
    expect(screen.getByText('—')).toHaveClass('score-unknown');
  });
});
