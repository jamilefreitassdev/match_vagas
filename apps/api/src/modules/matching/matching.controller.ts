import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { RequestUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import type { Page } from '../jobs/jobs.service.js';
import { ListMatchesQuery } from './dto/list-matches.query.js';
import type { MatchResult } from './match-calculator.js';
import { type JobMatch, MatchingService } from './matching.service.js';

@ApiTags('matching')
@ApiBearerAuth()
@Controller()
export class MatchingController {
  constructor(private readonly matching: MatchingService) {}

  @Get('me/matches')
  list(
    @CurrentUser() user: RequestUser,
    @Query() query: ListMatchesQuery,
  ): Promise<Page<JobMatch>> {
    return this.matching.listMatches(user.id, query);
  }

  @Get('jobs/:id/match')
  matchJob(
    @CurrentUser() user: RequestUser,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ): Promise<MatchResult> {
    return this.matching.matchJob(user.id, id);
  }
}
