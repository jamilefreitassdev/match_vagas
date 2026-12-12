import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { HttpClient } from '../../../common/http/http-client.js';
import {
  type JobSource,
  type RawJob,
  safeUrl,
  truncate,
} from './job-source.js';

const arbeitnowJobSchema = z.object({
  slug: z.string().min(1).max(255),
  company_name: z.string().default('Não informado'),
  title: z.string().min(1),
  description: z.string().default(''),
  remote: z.boolean().default(false),
  url: safeUrl,
  tags: z.array(z.string()).default([]),
  location: z.string().nullish(),
  created_at: z.number().int().positive(),
});

const arbeitnowResponseSchema = z.object({
  data: z.array(z.unknown()),
});

@Injectable()
export class ArbeitnowSource implements JobSource {
  readonly name = 'arbeitnow';
  private readonly logger = new Logger(ArbeitnowSource.name);
  private static readonly ENDPOINT =
    'https://www.arbeitnow.com/api/job-board-api';
  private static readonly MAX_PAGES = 3;

  constructor(private readonly http: HttpClient) {}

  async fetchJobs(): Promise<RawJob[]> {
    const jobs: RawJob[] = [];

    for (let page = 1; page <= ArbeitnowSource.MAX_PAGES; page++) {
      const payload = arbeitnowResponseSchema.parse(
        await this.http.getJson(`${ArbeitnowSource.ENDPOINT}?page=${page}`),
      );
      if (payload.data.length === 0) break;

      for (const item of payload.data) {
        const parsed = arbeitnowJobSchema.safeParse(item);
        if (!parsed.success) {
          this.logger.debug('Vaga ignorada: formato inesperado');
          continue;
        }
        const job = parsed.data;
        jobs.push({
          externalId: job.slug,
          title: truncate(job.title, 300),
          company: truncate(job.company_name, 200),
          location: job.location ? truncate(job.location, 200) : null,
          remote: job.remote,
          url: job.url,
          description: job.description,
          descriptionFormat: 'html',
          publishedAt: new Date(job.created_at * 1000),
          tags: job.tags,
        });
      }
    }
    return jobs;
  }
}
