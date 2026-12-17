import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { AttemptStore } from '../../../common/redis/attempt-store.js';
import { ATTEMPT_STORE } from '../../../common/redis/redis.module.js';

export const MAX_FAILED_LOGINS = 10;
export const LOCK_WINDOW_MS = 15 * 60 * 1000;

export class AccountLockedException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super(
      `Muitas tentativas de login para esta conta. Tente novamente em ${Math.ceil(
        retryAfterSeconds / 60,
      )} minuto(s).`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

@Injectable()
export class LoginAttemptsService {
  private readonly logger = new Logger(LoginAttemptsService.name);

  constructor(@Inject(ATTEMPT_STORE) private readonly store: AttemptStore) {}

  async assertNotLocked(email: string, trustedDevice = false): Promise<void> {
    if (trustedDevice) return;
    const state = await this.store.get(this.keyFor(email));
    if (state.count >= MAX_FAILED_LOGINS) {
      throw new AccountLockedException(Math.ceil(state.retryAfterMs / 1000));
    }
  }

  async registerFailure(email: string): Promise<void> {
    const key = this.keyFor(email);
    const state = await this.store.hit(key, LOCK_WINDOW_MS);
    if (state.count === MAX_FAILED_LOGINS) {
      this.logger.warn(
        { account: key.slice(6, 18) },
        'Conta bloqueada temporariamente por tentativas de login',
      );
    }
  }

  async reset(email: string): Promise<void> {
    await this.store.reset(this.keyFor(email));
  }

  private keyFor(email: string): string {
    return createHash('sha256')
      .update(email.trim().toLowerCase())
      .digest('hex');
  }
}
