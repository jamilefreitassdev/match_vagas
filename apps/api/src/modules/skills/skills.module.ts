import { Module } from '@nestjs/common';
import { SkillExtractor } from './skill-extractor.js';
import { SkillsController } from './skills.controller.js';

@Module({
  controllers: [SkillsController],
  providers: [SkillExtractor],
  exports: [SkillExtractor],
})
export class SkillsModule {}
