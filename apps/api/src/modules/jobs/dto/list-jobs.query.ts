import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { SKILL_IDS } from '../../skills/skill-catalog.js';
import {
  SENIORITY_LEVELS,
  type Seniority,
} from '../../skills/skill-extractor.js';

const toList = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== 'string') return value;
  return value
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
};

const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

export class PaginationQuery {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;
}

export class ListJobsQuery extends PaginationQuery {
  @ApiPropertyOptional({ description: 'Busca por título ou empresa' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    description:
      'IDs de skills separados por vírgula (todas devem estar presentes)',
    example: 'react,typescript',
  })
  @IsOptional()
  @Transform(toList)
  @ArrayMaxSize(10)
  @IsIn([...SKILL_IDS], {
    each: true,
    message: 'Skill desconhecida. Consulte GET /api/skills',
  })
  stack?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  remote?: boolean;

  @ApiPropertyOptional({ enum: SENIORITY_LEVELS })
  @IsOptional()
  @IsIn(SENIORITY_LEVELS)
  seniority?: Seniority;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  source?: string;
}
