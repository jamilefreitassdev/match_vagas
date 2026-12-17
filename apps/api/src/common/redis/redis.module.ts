import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  type AttemptStore,
  MemoryAttemptStore,
  RedisAttemptStore,
} from './attempt-store.js';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');
export const ATTEMPT_STORE = Symbol('ATTEMPT_STORE');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): Redis | null => {
        const url = config.get('REDIS_URL');
        return url ? new Redis(url, { maxRetriesPerRequest: 2 }) : null;
      },
    },
    {
      provide: ATTEMPT_STORE,
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis | null): AttemptStore =>
        redis ? new RedisAttemptStore(redis) : new MemoryAttemptStore(),
    },
  ],
  exports: [REDIS_CLIENT, ATTEMPT_STORE],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis | null) {}

  async onApplicationShutdown(): Promise<void> {
    await this.redis?.quit();
  }
}
