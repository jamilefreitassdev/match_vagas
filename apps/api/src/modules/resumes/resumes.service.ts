import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { expandSkills } from '../skills/skill-catalog.js';
import { SkillExtractor } from '../skills/skill-extractor.js';
import type { UpsertResumeDto } from './dto/upsert-resume.dto.js';
import { Resume } from './resume.entity.js';

@Injectable()
export class ResumesService {
  constructor(
    @InjectRepository(Resume) private readonly resumes: Repository<Resume>,
    private readonly extractor: SkillExtractor,
  ) {}

  async upsert(userId: string, dto: UpsertResumeDto): Promise<Resume> {
    const content = dto.content.replaceAll('\0', '').trim();
    const declaredSkills = [...new Set(dto.skills ?? [])];
    const skills = expandSkills([
      ...this.extractor.extract(content),
      ...declaredSkills,
    ]);
    const seniority = dto.seniority ?? this.extractor.detectSeniority(content);

    await this.resumes.upsert(
      { userId, content, declaredSkills, skills, seniority },
      { conflictPaths: ['userId'] },
    );
    return this.findByUser(userId);
  }

  async findByUser(userId: string): Promise<Resume> {
    const resume = await this.resumes.findOneBy({ userId });
    if (!resume) {
      throw new NotFoundException(
        'Cadastre seu currículo para ver a compatibilidade',
      );
    }
    return resume;
  }

  async remove(userId: string): Promise<void> {
    await this.resumes.delete({ userId });
  }
}
