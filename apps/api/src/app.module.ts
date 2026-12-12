import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Redis } from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';
import { RedisThrottlerStorage } from './common/throttler/redis-throttler.storage.js';
import { AppConfigService } from './config/app-config.service.js';
import { AppConfigModule } from './config/config.module.js';
import { buildDataSourceOptions } from './database/typeorm-options.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { JwtAuthGuard } from './modules/auth/jwt-auth.guard.js';
import { RolesGuard } from './modules/auth/roles.guard.js';
import { HealthController } from './modules/health/health.controller.js';
import { IngestionModule } from './modules/ingestion/ingestion.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { MatchingModule } from './modules/matching/matching.module.js';
import { ResumesModule } from './modules/resumes/resumes.module.js';
import { SkillsModule } from './modules/skills/skills.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL'),
          transport:
            config.get('NODE_ENV') === 'development'
              ? { target: 'pino-pretty' }
              : undefined,
          genReqId: (req, res) => {
            const header = req.headers['x-request-id'];
            const id =
              typeof header === 'string' && /^[\w-]{1,64}$/.test(header)
                ? header
                : crypto.randomUUID();
            res.setHeader('X-Request-Id', id);
            return id;
          },
          redact: {
            paths: [
              'req.headers.authorization',
              'req.headers.cookie',
              'res.headers["set-cookie"]',
            ],
            censor: '[redacted]',
          },
          autoLogging: { ignore: (req) => req.url === '/api/health' },
        },
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        ...buildDataSourceOptions(
          config.get('DATABASE_URL'),
          config.get('DATABASE_SSL'),
        ),
        migrationsRun: true,
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => {
        const redisUrl = config.get('REDIS_URL');
        return {
          throttlers: [{ name: 'default', ttl: 60_000, limit: 120 }],
          storage: redisUrl
            ? new RedisThrottlerStorage(
                new Redis(redisUrl, { maxRetriesPerRequest: 2 }),
              )
            : undefined,
        };
      },
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    SkillsModule,
    JobsModule,
    ResumesModule,
    MatchingModule,
    IngestionModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
