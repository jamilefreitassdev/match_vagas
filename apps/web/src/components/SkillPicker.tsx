import { useSkills } from '../lib/useSkills';

interface SkillPickerProps {
  selected: string[];
  onChange: (skills: string[]) => void;
  label: string;
}

export function SkillPicker({ selected, onChange, label }: SkillPickerProps) {
  const { skills } = useSkills();
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((skill) => skill !== id) : [...selected, id]);

  return (
    <fieldset className="skill-picker">
      <legend>{label}</legend>
      {skills.map((skill) => (
        <button
          key={skill.id}
          type="button"
          className={`chip chip-toggle${selected.includes(skill.id) ? ' active' : ''}`}
          aria-pressed={selected.includes(skill.id)}
          onClick={() => toggle(skill.id)}
        >
          {skill.label}
        </button>
      ))}
    </fieldset>
  );
}
