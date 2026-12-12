export function ScoreBadge({ score }: { score: number | null }) {
  if (score === null) {
    return (
      <span className="score score-unknown" title="Vaga sem skills reconhecidas">
        —
      </span>
    );
  }
  const level = score >= 70 ? 'high' : score >= 40 ? 'mid' : 'low';
  return (
    <span className={`score score-${level}`} aria-label={`Compatibilidade de ${score}%`}>
      {score}%
    </span>
  );
}
