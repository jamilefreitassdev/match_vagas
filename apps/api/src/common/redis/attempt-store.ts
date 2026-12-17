import type { Redis } from 'ioredis';

export interface AttemptState {
  count: number;
  retryAfterMs: number;
}

export interface AttemptStore {
  get(key: string): Promise<AttemptState>;
  hit(key: string, windowMs: number): Promise<AttemptState>;
  reset(key: string): Promise<void>;
}

const HIT_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return { count, redis.call('PTTL', KEYS[1]) }
`;

export class RedisAttemptStore implements AttemptStore {
  constructor(
    private readonly redis: Redis,
    private readonly prefix = 'attempts',
  ) {}

  async get(key: string): Promise<AttemptState> {
    const [count, ttl] = await this.redis
      .multi()
      .get(this.key(key))
      .pttl(this.key(key))
      .exec()
      .then((results) => (results ?? []).map(([, value]) => value));
    return {
      count: Number(count ?? 0),
      retryAfterMs: Math.max(Number(ttl ?? 0), 0),
    };
  }

  async hit(key: string, windowMs: number): Promise<AttemptState> {
    const [count, ttl] = (await this.redis.eval(
      HIT_SCRIPT,
      1,
      this.key(key),
      windowMs,
    )) as [number, number];
    return { count, retryAfterMs: Math.max(ttl, 0) };
  }

  async reset(key: string): Promise<void> {
    await this.redis.del(this.key(key));
  }

  private key(key: string): string {
    return `${this.prefix}:${key}`;
  }
}

export class MemoryAttemptStore implements AttemptStore {
  private readonly entries = new Map<
    string,
    { count: number; expiresAt: number }
  >();

  get(key: string): Promise<AttemptState> {
    return Promise.resolve(this.read(key));
  }

  hit(key: string, windowMs: number): Promise<AttemptState> {
    const now = Date.now();
    const current = this.entries.get(key);
    const entry =
      current && current.expiresAt > now
        ? { ...current, count: current.count + 1 }
        : { count: 1, expiresAt: now + windowMs };
    this.entries.set(key, entry);
    return Promise.resolve(this.read(key));
  }

  reset(key: string): Promise<void> {
    this.entries.delete(key);
    return Promise.resolve();
  }

  private read(key: string): AttemptState {
    const entry = this.entries.get(key);
    const now = Date.now();
    if (!entry || entry.expiresAt <= now) {
      this.entries.delete(key);
      return { count: 0, retryAfterMs: 0 };
    }
    return { count: entry.count, retryAfterMs: entry.expiresAt - now };
  }
}
