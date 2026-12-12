import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators.js';
import { SKILL_CATALOG, type SkillDefinition } from './skill-catalog.js';

@ApiTags('skills')
@Public()
@Controller('skills')
export class SkillsController {
  @Get()
  list(): Pick<SkillDefinition, 'id' | 'label' | 'category'>[] {
    return SKILL_CATALOG.map(({ id, label, category }) => ({
      id,
      label,
      category,
    }));
  }
}
