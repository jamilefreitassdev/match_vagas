import { Module } from '@nestjs/common';
import { HttpClient } from '../../common/http/http-client.js';
import { HttpModule } from '../../common/http/http.module.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { SkillsModule } from '../skills/skills.module.js';
import { IngestionController } from './ingestion.controller.js';
import { IngestionService } from './ingestion.service.js';
import { ArbeitnowSource } from './sources/arbeitnow.source.js';
import { GitHubIssuesSource } from './sources/github-issues.source.js';
import { JOB_SOURCES, type JobSource } from './sources/job-source.js';
import { RemotiveSource } from './sources/remotive.source.js';

@Module({
  imports: [HttpModule, JobsModule, SkillsModule],
  controllers: [IngestionController],
  providers: [
    IngestionService,
    RemotiveSource,
    ArbeitnowSource,
    {
      provide: JOB_SOURCES,
      inject: [RemotiveSource, ArbeitnowSource, HttpClient, AppConfigService],
      useFactory: (
        remotive: RemotiveSource,
        arbeitnow: ArbeitnowSource,
        http: HttpClient,
        config: AppConfigService,
      ): JobSource[] => {
        const token = config.get('GITHUB_TOKEN');
        return [
          remotive,
          arbeitnow,
          new GitHubIssuesSource('backend-br', 'backend-br/vagas', http, token),
          new GitHubIssuesSource(
            'frontend-br',
            'frontendbr/vagas',
            http,
            token,
          ),
          new GitHubIssuesSource('soujava', 'soujava/vagas-java', http, token),
          new GitHubIssuesSource(
            'react-brasil',
            'react-brasil/vagas',
            http,
            token,
          ),
          new GitHubIssuesSource(
            'cocoaheads-br',
            'CocoaHeadsBrasil/vagas',
            http,
            token,
          ),
        ];
      },
    },
  ],
  exports: [IngestionService],
})
export class IngestionModule {}
