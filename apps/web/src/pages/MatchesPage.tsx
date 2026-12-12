import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { api, type MatchFilters } from '../api/endpoints';
import { ErrorMessage } from '../components/ErrorMessage';
import { JobCard } from '../components/JobCard';
import { Pagination } from '../components/Pagination';

export function MatchesPage() {
  const [filters, setFilters] = useState<MatchFilters>({ page: 1, minScore: 40 });
  const { data, error, isPending } = useQuery({
    queryKey: ['matches', filters],
    queryFn: () => api.matches(filters),
    placeholderData: keepPreviousData,
    retry: false,
  });

  if (error instanceof ApiError && error.status === 404) {
    return (
      <section className="card empty">
        <h1>Vagas para você</h1>
        <p>Cadastre seu currículo para ver as vagas mais compatíveis com o seu perfil.</p>
        <Link to="/curriculo" className="button">
          Cadastrar currículo
        </Link>
      </section>
    );
  }

  return (
    <section>
      <h1>Vagas para você</h1>
      <div className="toolbar">
        <label>
          Compatibilidade mínima: <strong>{filters.minScore}%</strong>
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={filters.minScore}
            onChange={(event) => setFilters({ ...filters, minScore: Number(event.target.value), page: 1 })}
          />
        </label>
        <label className="inline">
          <input
            type="checkbox"
            checked={filters.remote === true}
            onChange={(event) =>
              setFilters({ ...filters, remote: event.target.checked ? true : undefined, page: 1 })
            }
          />
          Apenas remotas
        </label>
      </div>
      <ErrorMessage error={error} />
      {isPending && <p className="muted">Calculando compatibilidade…</p>}
      {data && (
        <>
          <p className="muted">{data.total} vagas compatíveis</p>
          <div className="list">
            {data.items.map(({ job, match }) => (
              <JobCard key={job.id} job={job} match={match} />
            ))}
          </div>
          <Pagination {...data} onChange={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </section>
  );
}
