import { MemoryAttemptStore } from '../../../common/redis/attempt-store.js';
import {
  AccountLockedException,
  LOCK_WINDOW_MS,
  LoginAttemptsService,
  MAX_FAILED_LOGINS,
} from './login-attempts.service.js';

describe('LoginAttemptsService', () => {
  let service: LoginAttemptsService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new LoginAttemptsService(new MemoryAttemptStore());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function fail(email: string, times: number) {
    for (let i = 0; i < times; i++) await service.registerFailure(email);
  }

  it('bloqueia a conta ao atingir o limite de falhas', async () => {
    await fail('ana@example.com', MAX_FAILED_LOGINS - 1);
    await expect(
      service.assertNotLocked('ana@example.com'),
    ).resolves.toBeUndefined();

    await fail('ana@example.com', 1);
    const error = await service
      .assertNotLocked('ana@example.com')
      .catch((err: unknown) => err);
    expect(error).toBeInstanceOf(AccountLockedException);
    expect((error as AccountLockedException).retryAfterSeconds).toBe(
      LOCK_WINDOW_MS / 1000,
    );
  });

  it('trata o e-mail sem diferenciar maiúsculas e espaços', async () => {
    await fail(' ANA@example.com ', MAX_FAILED_LOGINS);
    await expect(
      service.assertNotLocked('ana@example.com'),
    ).rejects.toBeInstanceOf(AccountLockedException);
  });

  it('não afeta outras contas', async () => {
    await fail('ana@example.com', MAX_FAILED_LOGINS);
    await expect(
      service.assertNotLocked('bia@example.com'),
    ).resolves.toBeUndefined();
  });

  it('libera a conta quando a janela expira', async () => {
    await fail('ana@example.com', MAX_FAILED_LOGINS);
    vi.advanceTimersByTime(LOCK_WINDOW_MS + 1);
    await expect(
      service.assertNotLocked('ana@example.com'),
    ).resolves.toBeUndefined();
  });

  it('não bloqueia dispositivos confiáveis da própria conta', async () => {
    await fail('ana@example.com', MAX_FAILED_LOGINS);
    await expect(
      service.assertNotLocked('ana@example.com', true),
    ).resolves.toBeUndefined();
  });

  it('zera o contador depois de um login bem-sucedido', async () => {
    await fail('ana@example.com', MAX_FAILED_LOGINS - 1);
    await service.reset('ana@example.com');
    await fail('ana@example.com', MAX_FAILED_LOGINS - 1);
    await expect(
      service.assertNotLocked('ana@example.com'),
    ).resolves.toBeUndefined();
  });
});
