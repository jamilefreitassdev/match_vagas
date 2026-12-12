import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { RequestUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/decorators.js';
import { UpsertResumeDto } from './dto/upsert-resume.dto.js';
import type { Resume } from './resume.entity.js';
import { ResumesService } from './resumes.service.js';

@ApiTags('resume')
@ApiBearerAuth()
@Controller('me/resume')
export class ResumesController {
  constructor(private readonly resumes: ResumesService) {}

  @Get()
  get(@CurrentUser() user: RequestUser): Promise<Resume> {
    return this.resumes.findByUser(user.id);
  }

  @Put()
  upsert(
    @CurrentUser() user: RequestUser,
    @Body() dto: UpsertResumeDto,
  ): Promise<Resume> {
    return this.resumes.upsert(user.id, dto);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUser() user: RequestUser): Promise<void> {
    return this.resumes.remove(user.id);
  }
}
