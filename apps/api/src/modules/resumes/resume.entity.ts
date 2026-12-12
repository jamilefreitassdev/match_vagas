import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Seniority } from '../skills/skill-extractor.js';
import { User } from '../users/user.entity.js';

@Entity({ name: 'resumes' })
export class Resume {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ type: 'text' })
  content: string;

  @Column({
    name: 'declared_skills',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  declaredSkills: string[];

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  skills: string[];

  @Column({ type: 'varchar', length: 16, nullable: true })
  seniority: Seniority | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
