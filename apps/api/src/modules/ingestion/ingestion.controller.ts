import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Roles } from '../auth/decorators.js';
import { UserRole } from '../users/user.entity.js';
import { type IngestionReport, IngestionService } from './ingestion.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@Roles(UserRole.Admin)
@Controller('admin/ingestion')
export class IngestionController {
  constructor(private readonly ingestion: IngestionService) {}

  @Post('run')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 2, ttl: 60_000 } })
  run(): Promise<IngestionReport> {
    return this.ingestion.run();
  }
}
