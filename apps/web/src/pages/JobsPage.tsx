import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, type JobFilters } from '../api/endpoints';
import type { Seniority } from '../api/types';
import { ErrorMessage } from '../components/ErrorMessage';
import { ExternalSearchLinks } from '../components/ExternalSearchLinks';
import { JobCard } from '../components/JobCard';
import { Pagination } from '../components/Pagination';
import { SkillPicker } from '../components/SkillPicker';
import { buildSearchTerms } from '../lib/externalSearch';
import { SENIORITY_LABELS } from '../lib/format';
import { useSkills } from '../lib/useSkills';

export function JobsPage() {
  const [filters, setFilters] = useState<JobFilters>({ page: 1 });
  const [search, setSearch] = useState('');
  const { labelOf } = useSkills();
  const externalTerms = buildSearchTerms([filters.q, ...(filters.stack ?? []).map(labelOf)]);

  const { data, error, isPending } = useQuery({
    queryKey: ['jobs', filters],
    queryFn: () => api.jobs(filters),
    placeholderData: keepPreviousData,
  });

  const update = (patch: Partial<JobFilters>) =>
    setFilters((current) => ({ ...current, ...patch, page: patch.page ?? 1 }));

  const handleSearch = (event: FormEvent) => {
    event.preventDefault();
    update({ q: search.trim() || undefined });
  };

  return (
    <div className="layout-sidebar">
      <aside className="filters card">
        <form onSubmit={handleSearch}>
          <label>
            Buscar
            <input
              type="search"
              value={search}
              maxLength={100}
              placeholder="Cargo ou empresa"
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
        </form>
        <label className="inline">
          <input
            type="checkbox"
            checked={filters.remote === true}
            onChange={(event) => update({ remote: event.target.checked ? true : undefined })}
          />
          Apenas remotas
        </label>
        <label>
          Senioridade
          <select
            value={filters.seniority ?? ''}
            onChange={(event) =>
              update({ seniority: (event.target.value || undefined) as Seniority | undefined })
            }
          >
            <option value="">Todas</option>
            {Object.entries(SENIORITY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <SkillPicker label="Stack" selected={filters.stack ?? []} onChange={(stack) => update({ stack })} />
      </aside>

      <section>
        <h1>Vagas</h1>
        <ErrorMessage error={error} />
        {isPending && <p className="muted">Carregando vagas…</p>}
        {data && (
          <>
            <p className="muted">{data.total} vagas encontradas</p>
            <div className="list">
              {data.items.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
            <Pagination {...data} onChange={(page) => update({ page })} />
          </>
        )}
        <ExternalSearchLinks terms={externalTerms} />
      </section>
    </div>
  );
}
