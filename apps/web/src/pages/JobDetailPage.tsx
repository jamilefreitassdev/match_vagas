import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { useAuth } from '../auth/useAuth';
import { ErrorMessage } from '../components/ErrorMessage';
import { ScoreBadge } from '../components/ScoreBadge';
import { SkillChips } from '../components/SkillChips';
import { describeJob, formatDate, safeExternalUrl, SENIORITY_FIT_LABELS } from '../lib/format';

function MatchPanel({ jobId }: { jobId: string }) {
  const { data, error } = useQuery({
    queryKey: ['match', jobId],
    queryFn: () => api.jobMatch(jobId),
    retry: false,
  });

  if (error instanceof ApiError && error.status === 404) {
    return (
      <p>
        <Link to="/curriculo">Cadastre seu currículo</Link> para ver a compatibilidade.
      </p>
    );
  }
  if (error) return <ErrorMessage error={error} />;
  if (!data) return <p className="muted">Calculando…</p>;

  return (
    <div className="match-panel">
      <div className="match-score">
        <ScoreBadge score={data.score} />
        <span>{SENIORITY_FIT_LABELS[data.seniorityFit]}</span>
      </div>
      {data.matchedSkills.length > 0 && <h4>Você já tem</h4>}
      <SkillChips skills={[...data.matchedSkills, ...data.matchedOptionalSkills]} variant="matched" />
      {data.missingSkills.length > 0 && <h4>Faltam (requisitos)</h4>}
      <SkillChips skills={data.missingSkills} variant="missing" />
      {data.missingOptionalSkills.length > 0 && <h4>Diferenciais que você não tem</h4>}
      <SkillChips skills={data.missingOptionalSkills} variant="optional" />
    </div>
  );
}

export function JobDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const { data: job, error, isPending } = useQuery({ queryKey: ['job', id], queryFn: () => api.job(id) });

  if (isPending) return <p className="muted">Carregando…</p>;
  if (error || !job) return <ErrorMessage error={error} />;

  const externalUrl = safeExternalUrl(job.url);

  return (
    <div className="layout-sidebar reverse">
      <article className="card job-detail">
        <Link to="/" className="muted">
          ← Voltar
        </Link>
        <h1>{job.title}</h1>
        <p className="muted">{describeJob(job)}</p>
        <p className="meta">
          Publicada em {formatDate(job.publishedAt)} · via {job.source}
        </p>
        <SkillChips skills={job.skills} />
        <SkillChips skills={job.optionalSkills} variant="optional" />
        <div className="description">{job.description}</div>
        {externalUrl && (
          <a className="button" href={externalUrl} target="_blank" rel="noopener noreferrer nofollow">
            Ver vaga original
          </a>
        )}
      </article>
      <aside className="card">
        <h2>Compatibilidade</h2>
        {user ? (
          <MatchPanel jobId={job.id} />
        ) : (
          <p>
            <Link to="/entrar" state={{ from: `/vagas/${job.id}` }}>
              Entre
            </Link>{' '}
            para ver o quanto esta vaga combina com você.
          </p>
        )}
      </aside>
    </div>
  );
}
