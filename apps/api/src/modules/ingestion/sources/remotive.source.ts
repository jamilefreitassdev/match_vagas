import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { HttpClient } from '../../../common/http/http-client.js';
import {
  type JobSource,
  type RawJob,
  safeUrl,
  truncate,
} from './job-source.js';

const remotiveJobSchema = z.object({
  id: z.number().int(),
  url: safeUrl,
  title: z.string().min(1),
  company_name: z.string().default('Não informado'),
  tags: z.array(z.string()).default([]),
  publication_date: z.string(),
  candidate_required_location: z.string().nullish(),
  description: z.string().default(''),
});

const remotiveResponseSchema = z.object({
  jobs: z.array(z.unknown()),
});

@Injectable()
export class RemotiveSource implements JobSource {
  readonly name = 'remotive';
  private readonly logger = new Logger(RemotiveSource.name);
  private static readonly ENDPOINT =
    'https://remotive.com/api/remote-jobs?category=software-dev&limit=200';

  constructor(private readonly http: HttpClient) {}

  async fetchJobs(): Promise<RawJob[]> {
    const payload = remotiveResponseSchema.parse(
      await this.http.getJson(RemotiveSource.ENDPOINT),
    );

    const jobs: RawJob[] = [];
    for (const item of payload.jobs) {
      const parsed = remotiveJobSchema.safeParse(item);
      if (!parsed.success) {
        this.logger.debug('Vaga ignorada: formato inesperado');
        continue;
      }
      const job = parsed.data;
      const publishedAt = new Date(job.publication_date);
      if (Number.isNaN(publishedAt.getTime())) continue;

      jobs.push({
        externalId: String(job.id),
        title: truncate(job.title, 300),
        company: truncate(job.company_name, 200),
        location: job.candidate_required_location
          ? truncate(job.candidate_required_location, 200)
          : null,
        remote: true,
        url: job.url,
        description: job.description,
        descriptionFormat: 'html',
        publishedAt,
        tags: job.tags,
      });
    }
    return jobs;
  }
}
