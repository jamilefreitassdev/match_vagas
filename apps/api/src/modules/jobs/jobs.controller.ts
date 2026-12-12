import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { ListJobsQuery } from './dto/list-jobs.query.js';
import type { Job } from './job.entity.js';
import { type JobSummary, JobsService, type Page } from './jobs.service.js';

@ApiTags('jobs')
@Public()
@Controller('jobs')
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  @Get()
  list(@Query() query: ListJobsQuery): Promise<Page<JobSummary>> {
    return this.jobs.list(query);
  }

  @Get(':id')
  findOne(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<Job> {
    return this.jobs.findById(id);
  }
}
