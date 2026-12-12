import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '../api/endpoints';

export function useSkills() {
  const query = useQuery({ queryKey: ['skills'], queryFn: api.skills, staleTime: Infinity });
  const labels = useMemo(
    () => new Map((query.data ?? []).map((skill) => [skill.id, skill.label])),
    [query.data],
  );
  return { skills: query.data ?? [], labelOf: (id: string) => labels.get(id) ?? id };
}
