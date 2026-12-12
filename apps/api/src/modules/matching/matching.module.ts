import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module.js';
import { ResumesModule } from '../resumes/resumes.module.js';
import { MatchCalculator } from './match-calculator.js';
import { MatchingController } from './matching.controller.js';
import { MatchingService } from './matching.service.js';

@Module({
  imports: [JobsModule, ResumesModule],
  controllers: [MatchingController],
  providers: [MatchingService, MatchCalculator],
})
export class MatchingModule {}
