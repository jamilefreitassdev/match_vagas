import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import type { Resume, Seniority } from '../api/types';
import { DeleteAccount } from '../components/DeleteAccount';
import { ErrorMessage } from '../components/ErrorMessage';
import { SkillChips } from '../components/SkillChips';
import { SkillPicker } from '../components/SkillPicker';
import { SENIORITY_LABELS } from '../lib/format';

const MIN_LENGTH = 50;
const MAX_LENGTH = 20_000;
const RESUME_KEY = ['resume'];

export function ResumePage() {
  const { data, error, isPending } = useQuery<Resume | null>({
    queryKey: RESUME_KEY,
    queryFn: api.resume,
    retry: false,
  });
  const notFound = error instanceof ApiError && error.status === 404;

  if (isPending && !notFound) return <p className="muted">Carregando…</p>;
  if (error && !notFound) return <ErrorMessage error={error} />;
  return <ResumeForm resume={data ?? null} />;
}

function ResumeForm({ resume }: { resume: Resume | null }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState(resume?.content ?? '');
  const [skills, setSkills] = useState<string[]>(resume?.declaredSkills ?? []);
  const [seniority, setSeniority] = useState<Seniority | ''>(resume?.seniority ?? '');

  const refreshMatches = () =>
    queryClient.invalidateQueries({
      predicate: (query) => ['matches', 'match'].includes(String(query.queryKey[0])),
    });

  const save = useMutation({
    mutationFn: () => api.saveResume({ content, skills, seniority: seniority || undefined }),
    onSuccess: (saved) => {
      queryClient.setQueryData(RESUME_KEY, saved);
      void refreshMatches();
    },
  });

  const remove = useMutation({
    mutationFn: api.deleteResume,
    onSuccess: () => {
      queryClient.setQueryData(RESUME_KEY, null);
      setContent('');
      setSkills([]);
      setSeniority('');
      save.reset();
      void refreshMatches();
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate();
  };

  return (
    <div className="layout-sidebar reverse">
      <section className="card">
        <h1>Seu currículo</h1>
        <p className="muted">
          Cole o texto do seu currículo. As tecnologias são identificadas automaticamente e você pode
          completar a lista abaixo.
        </p>
        <form onSubmit={handleSubmit}>
          <label>
            Texto do currículo
            <textarea
              value={content}
              rows={14}
              minLength={MIN_LENGTH}
              maxLength={MAX_LENGTH}
              required
              onChange={(event) => setContent(event.target.value)}
            />
            <small className="muted">
              {content.length.toLocaleString('pt-BR')} / {MAX_LENGTH.toLocaleString('pt-BR')} caracteres
            </small>
          </label>
          <label>
            Senioridade
            <select
              value={seniority}
              onChange={(event) => setSeniority(event.target.value as Seniority | '')}
            >
              <option value="">Detectar pelo texto</option>
              {Object.entries(SENIORITY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <SkillPicker label="Outras tecnologias que você domina" selected={skills} onChange={setSkills} />
          <ErrorMessage error={save.error ?? remove.error} />
          {save.isSuccess && <p className="success">Currículo salvo.</p>}
          <div className="actions">
            <button type="submit" disabled={save.isPending || content.length < MIN_LENGTH}>
              {save.isPending ? 'Salvando…' : 'Salvar'}
            </button>
            {resume && (
              <button
                type="button"
                className="danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate()}
              >
                Apagar currículo
              </button>
            )}
          </div>
        </form>
      </section>
      <aside className="card">
        <h2>Tecnologias identificadas</h2>
        {resume ? (
          <>
            <SkillChips skills={resume.skills} variant="matched" />
            {resume.seniority && <p>Senioridade: {SENIORITY_LABELS[resume.seniority]}</p>}
          </>
        ) : (
          <p className="muted">Salve o currículo para ver o que foi identificado.</p>
        )}
        <hr />
        <h2>Conta</h2>
        <DeleteAccount />
      </aside>
    </div>
  );
}
