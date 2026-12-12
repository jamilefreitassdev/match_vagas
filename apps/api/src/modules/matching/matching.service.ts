import { Injectable } from '@nestjs/common';
import type { Job } from '../jobs/job.entity.js';
import {
  type JobSummary,
  JobsService,
  type Page,
} from '../jobs/jobs.service.js';
import { ResumesService } from '../resumes/resumes.service.js';
import type { ListMatchesQuery } from './dto/list-matches.query.js';
import { MatchCalculator, type MatchResult } from './match-calculator.js';

export interface JobMatch {
  job: JobSummary;
  match: MatchResult;
}

const CANDIDATE_POOL = 500;

@Injectable()
export class MatchingService {
  constructor(
    private readonly jobs: JobsService,
    private readonly resumes: ResumesService,
    private readonly calculator: MatchCalculator,
  ) {}

  async matchJob(userId: string, jobId: string): Promise<MatchResult> {
    const [resume, job] = await Promise.all([
      this.resumes.findByUser(userId),
      this.jobs.findById(jobId),
    ]);
    return this.calculator.calculate(job, resume);
  }

  async listMatches(
    userId: string,
    query: ListMatchesQuery,
  ): Promise<Page<JobMatch>> {
    const resume = await this.resumes.findByUser(userId);
    const empty = {
      items: [],
      total: 0,
      page: query.page,
      pageSize: query.pageSize,
    };
    if (resume.skills.length === 0) return empty;

    const pool = await this.jobs.findRecentWithAnySkill(
      resume.skills,
      CANDIDATE_POOL,
    );
    const ranked = pool
      .filter(
        (job) => query.remote === undefined || job.remote === query.remote,
      )
      .map((job) => ({
        job: toSummary(job),
        match: this.calculator.calculate(job, resume),
      }))
      .filter(
        ({ match }) => match.score !== null && match.score >= query.minScore,
      )
      .sort(
        (a, b) =>
          (b.match.score ?? 0) - (a.match.score ?? 0) ||
          b.job.publishedAt.getTime() - a.job.publishedAt.getTime(),
      );

    const start = (query.page - 1) * query.pageSize;
    return {
      items: ranked.slice(start, start + query.pageSize),
      total: ranked.length,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
}

function toSummary(job: Job): JobSummary {
  const {
    description: _description,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ...summary
  } = job;
  return summary;
}
