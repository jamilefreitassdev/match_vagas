import { Redis } from 'ioredis';
import { RedisThrottlerStorage } from './redis-throttler.storage.js';

const redisUrl = process.env.REDIS_TEST_URL;

describe.skipIf(!redisUrl)('RedisThrottlerStorage', () => {
  let redis: Redis;
  let storage: RedisThrottlerStorage;

  beforeAll(() => {
    redis = new Redis(redisUrl!);
    storage = new RedisThrottlerStorage(redis, `test-${Date.now()}`);
  });

  afterAll(async () => {
    await storage.onModuleDestroy();
  });

  it('conta requisições e bloqueia ao passar do limite', async () => {
    const hit = () => storage.increment('ip', 60_000, 2, 30_000, 'default');

    await expect(hit()).resolves.toMatchObject({
      totalHits: 1,
      isBlocked: false,
    });
    await expect(hit()).resolves.toMatchObject({
      totalHits: 2,
      isBlocked: false,
    });
    const blocked = await hit();
    expect(blocked.isBlocked).toBe(true);
    expect(blocked.timeToBlockExpire).toBe(30);
    await expect(hit()).resolves.toMatchObject({ isBlocked: true });
  });
});
