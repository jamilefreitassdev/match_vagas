import { useSkills } from '../lib/useSkills';

interface SkillChipsProps {
  skills: string[];
  variant?: 'default' | 'matched' | 'missing' | 'optional';
}

export function SkillChips({ skills, variant = 'default' }: SkillChipsProps) {
  const { labelOf } = useSkills();
  if (skills.length === 0) return null;
  return (
    <ul className="chips">
      {skills.map((skill) => (
        <li key={skill} className={`chip chip-${variant}`}>
          {labelOf(skill)}
        </li>
      ))}
    </ul>
  );
}
