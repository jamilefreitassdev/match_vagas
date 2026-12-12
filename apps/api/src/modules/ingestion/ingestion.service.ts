import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { CronJob } from 'cron';
import { LessThan, type Repository } from 'typeorm';
import { htmlToText } from '../../common/text/html-to-text.js';
import { markdownToText } from '../../common/text/markdown-to-text.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { Job } from '../jobs/job.entity.js';
import { SkillExtractor } from '../skills/skill-extractor.js';
import {
  JOB_SOURCES,
  type JobSource,
  type RawJob,
} from './sources/job-source.js';

export interface SourceReport {
  source: string;
  fetched: number;
  saved: number;
  error?: string;
}

export interface IngestionReport {
  startedAt: Date;
  finishedAt: Date;
  sources: SourceReport[];
  removed: number;
}

const UPSERT_CHUNK = 100;
const RETENTION_DAYS = 60;
const MAX_DESCRIPTION = 20_000;

@Injectable()
export class IngestionService implements OnApplicationBootstrap {
  private readonly logger = new Logger(IngestionService.name);
  private running: Promise<IngestionReport> | null = null;

  constructor(
    @Inject(JOB_SOURCES) private readonly sources: JobSource[],
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    private readonly skills: SkillExtractor,
    private readonly config: AppConfigService,
    private readonly scheduler: SchedulerRegistry,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.get('INGESTION_ENABLED')) return;

    const job = CronJob.from({
      cronTime: this.config.get('INGESTION_CRON'),
      onTick: () => {
        this.run().catch((error: unknown) =>
          this.logger.error({ err: error }, 'Falha na coleta agendada'),
        );
      },
    });
    this.scheduler.addCronJob('job-ingestion', job);
    job.start();
    this.logger.log(`Coleta agendada: ${this.config.get('INGESTION_CRON')}`);
  }

  run(): Promise<IngestionReport> {
    this.running ??= this.execute().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  normalize(source: string, raw: RawJob): Partial<Job> {
    const description =
      raw.descriptionFormat === 'html'
        ? htmlToText(raw.description, MAX_DESCRIPTION)
        : markdownToText(raw.description, MAX_DESCRIPTION);

    const { required, optional } = this.skills.extractWeighted(
      raw.title,
      `${description}\n${raw.tags.join(', ')}`,
    );

    return {
      source,
      externalId: raw.externalId,
      title: raw.title,
      company: raw.company,
      location: raw.location,
      remote: raw.remote,
      url: raw.url,
      description,
      skills: required,
      optionalSkills: optional,
      seniority: this.skills.detectSeniority(
        `${raw.title} ${raw.tags.join(' ')}`,
      ),
      publishedAt: raw.publishedAt,
    };
  }

  private async execute(): Promise<IngestionReport> {
    const startedAt = new Date();
    const reports = await Promise.all(
      this.sources.map((source) => this.ingest(source)),
    );
    const removed = await this.removeStale();
    const report = {
      startedAt,
      finishedAt: new Date(),
      sources: reports,
      removed,
    };
    this.logger.log({ report }, 'Coleta concluída');
    return report;
  }

  private async ingest(source: JobSource): Promise<SourceReport> {
    try {
      const raw = await source.fetchJobs();
      const rows = raw.map((job) => this.normalize(source.name, job));
      let saved = 0;
      for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
        const chunk = rows.slice(i, i + UPSERT_CHUNK);
        await this.jobs.upsert(chunk, {
          conflictPaths: ['source', 'externalId'],
          skipUpdateIfNoValuesChanged: true,
        });
        saved += chunk.length;
      }
      return { source: source.name, fetched: raw.length, saved };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'erro desconhecido';
      this.logger.warn(`Fonte ${source.name} falhou: ${message}`);
      return { source: source.name, fetched: 0, saved: 0, error: message };
    }
  }

  private async removeStale(): Promise<number> {
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const result = await this.jobs.delete({ publishedAt: LessThan(cutoff) });
    return result.affected ?? 0;
  }
}
