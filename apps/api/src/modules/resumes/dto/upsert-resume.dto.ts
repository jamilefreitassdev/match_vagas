import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';
import { SKILL_IDS } from '../../skills/skill-catalog.js';
import {
  SENIORITY_LEVELS,
  type Seniority,
} from '../../skills/skill-extractor.js';

export class UpsertResumeDto {
  @ApiProperty({
    description: 'Texto do currículo',
    minLength: 50,
    maxLength: 20000,
  })
  @IsString()
  @Length(50, 20_000, {
    message: 'O currículo deve ter entre 50 e 20.000 caracteres',
  })
  content: string;

  @ApiPropertyOptional({
    description: 'Skills informadas manualmente',
    example: ['react'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsIn([...SKILL_IDS], {
    each: true,
    message: 'Skill desconhecida. Consulte GET /api/skills',
  })
  skills?: string[];

  @ApiPropertyOptional({ enum: SENIORITY_LEVELS })
  @IsOptional()
  @IsIn(SENIORITY_LEVELS)
  seniority?: Seniority;
}
