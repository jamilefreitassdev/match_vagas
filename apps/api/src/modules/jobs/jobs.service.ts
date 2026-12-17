import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { escapeLikePattern } from '../../common/text/normalize.js';
import type { ListJobsQuery } from './dto/list-jobs.query.js';
import { Job } from './job.entity.js';

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type JobSummary = Omit<Job, 'description' | 'createdAt' | 'updatedAt'>;

const SUMMARY_COLUMNS = [
  'job.id',
  'job.source',
  'job.externalId',
  'job.title',
  'job.company',
  'job.location',
  'job.remote',
  'job.url',
  'job.skills',
  'job.optionalSkills',
  'job.seniority',
  'job.publishedAt',
];

@Injectable()
export class JobsService {
  constructor(@InjectRepository(Job) private readonly jobs: Repository<Job>) {}

  async list(query: ListJobsQuery): Promise<Page<JobSummary>> {
    const qb = this.jobs
      .createQueryBuilder('job')
      .select(SUMMARY_COLUMNS)
      .orderBy('job.publishedAt', 'DESC')
      .addOrderBy('job.id', 'ASC')
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    if (query.q) {
      qb.andWhere(
        "(job.title ILIKE :q ESCAPE '\\' OR job.company ILIKE :q ESCAPE '\\')",
        {
          q: `%${escapeLikePattern(query.q)}%`,
        },
      );
    }
    if (query.stack?.length) {
      qb.andWhere('job.skills @> :stack', { stack: query.stack });
    }
    if (query.remote !== undefined) {
      qb.andWhere('job.remote = :remote', { remote: query.remote });
    }
    if (query.seniority) {
      qb.andWhere('job.seniority = :seniority', { seniority: query.seniority });
    }
    if (query.source) {
      qb.andWhere('job.source = :source', { source: query.source });
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page: query.page, pageSize: query.pageSize };
  }

  async findById(id: string): Promise<Job> {
    const job = await this.jobs.findOneBy({ id });
    if (!job) throw new NotFoundException('Vaga não encontrada');
    return job;
  }

  findRecentWithAnySkill(
    skills: string[],
    limit: number,
  ): Promise<JobSummary[]> {
    return this.jobs
      .createQueryBuilder('job')
      .select(SUMMARY_COLUMNS)
      .where('(job.skills && :skills OR job.optional_skills && :skills)', {
        skills,
      })
      .orderBy('job.publishedAt', 'DESC')
      .take(limit)
      .getMany();
  }
}
