import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Repository } from 'typeorm';
import { MemoryAttemptStore } from '../../common/redis/attempt-store.js';
import type { AppConfigService } from '../../config/app-config.service.js';
import { type User, UserRole } from '../users/user.entity.js';
import type { UsersService } from '../users/users.service.js';
import { AuthService, EMAIL_NOT_VERIFIED } from './auth.service.js';
import { DeviceTrustService } from './devices/device-trust.service.js';
import { LoginAttemptsService } from './login-attempts/login-attempts.service.js';
import { PasswordService } from './password.service.js';
import type { RefreshToken } from './refresh-token.entity.js';
import { TokenService } from './token.service.js';
import type { TwoFactorService } from './two-factor/two-factor.service.js';

const config = {
  get: (key: string) =>
    ({
      JWT_ACCESS_SECRET: 'segredo-de-teste-com-mais-de-trinta-e-dois-chars',
      JWT_ACCESS_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 7,
    })[key],
} as unknown as AppConfigService;

const PASSWORD = 'senhaSegura123';

describe('AuthService', () => {
  const passwords = new PasswordService();
  const tokens = new TokenService(new JwtService(), config);
  const devices = new DeviceTrustService(config);
  let passwordHash: string;
  let user: User;
  let users: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
  };
  let refreshTokens: {
    insert: ReturnType<typeof vi.fn>;
    findOneBy: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let twoFactor: { verify: ReturnType<typeof vi.fn> };
  let service: AuthService;

  beforeAll(async () => {
    passwordHash = await passwords.hash(PASSWORD);
  });

  beforeEach(() => {
    user = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ana@example.com',
      name: 'Ana',
      passwordHash,
      role: UserRole.User,
      emailVerifiedAt: new Date(),
      passwordChangedAt: new Date(),
      totpSecret: null,
      totpPendingSecret: null,
      totpEnabledAt: null,
      totpLastStep: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      findById: vi.fn().mockResolvedValue(user),
    };
    refreshTokens = {
      insert: vi.fn(),
      findOneBy: vi.fn(),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    twoFactor = { verify: vi.fn() };
    service = new AuthService(
      users as unknown as UsersService,
      passwords,
      tokens,
      config,
      new LoginAttemptsService(new MemoryAttemptStore()),
      devices,
      twoFactor as unknown as TwoFactorService,
      refreshTokens as unknown as Repository<RefreshToken>,
    );
  });

  const login = (password = PASSWORD, device?: string) =>
    service.login({ email: user.email, password }, device);

  it('guarda o refresh token apenas como hash', async () => {
    const result = await login();
    if (result.kind !== 'session') throw new Error('esperava sessão');

    const stored = refreshTokens.insert.mock.calls[0][0] as {
      tokenHash: string;
    };
    const secret = result.session.refreshToken.split('.')[1]!;
    expect(stored.tokenHash).toBe(tokens.hashSecret(secret));
    expect(stored.tokenHash).not.toContain(secret);
  });

  it('exige e-mail confirmado, mas só depois de validar a senha', async () => {
    user.emailVerifiedAt = null;
    await expect(login('senhaErrada123')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(login()).rejects.toMatchObject({
      response: expect.objectContaining({ code: EMAIL_NOT_VERIFIED }),
    });
    await expect(login()).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('pede o segundo fator quando o 2FA está ativo e não cria sessão', async () => {
    user.totpEnabledAt = new Date();
    const result = await login();

    expect(result.kind).toBe('two-factor');
    expect(refreshTokens.insert).not.toHaveBeenCalled();
    if (result.kind === 'two-factor') {
      await expect(
        tokens.verifyAccessToken(result.challengeToken),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
  });

  it('conclui o login com 2FA somente com código válido', async () => {
    user.totpEnabledAt = new Date();
    const result = await login();
    if (result.kind !== 'two-factor') throw new Error('esperava desafio');

    twoFactor.verify.mockResolvedValueOnce(false);
    await expect(
      service.completeTwoFactorLogin(result.challengeToken, '000000'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    twoFactor.verify.mockResolvedValueOnce(true);
    const session = await service.completeTwoFactorLogin(
      result.challengeToken,
      '123456',
    );
    expect(session.accessToken).toEqual(expect.any(String));
  });

  it('não aceita token de acesso como desafio de 2FA', async () => {
    user.totpEnabledAt = new Date();
    const accessToken = await tokens.signAccessToken({
      sub: user.id,
      passwordVersion: 1,
    });
    await expect(
      service.completeTwoFactorLogin(accessToken, '123456'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('bloqueia a conta após 10 senhas erradas, mesmo com a senha certa depois', async () => {
    for (let i = 0; i < 10; i++) {
      await expect(login(`errada${i}`)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    }
    await expect(login()).rejects.toMatchObject({ status: 429 });
  });

  it('deixa o dono entrar pelo dispositivo confiável durante o bloqueio', async () => {
    const trusted = devices.issue(user.email);
    for (let i = 0; i < 10; i++) {
      await expect(login(`errada${i}`)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    }
    await expect(
      login(PASSWORD, devices.issue('outra@example.com')),
    ).rejects.toMatchObject({ status: 429 });
    await expect(login(PASSWORD, 'cookie-falso')).rejects.toMatchObject({
      status: 429,
    });
    await expect(login(PASSWORD, trusted)).resolves.toMatchObject({
      kind: 'session',
    });
  });

  it('revoga a família inteira quando um token já usado reaparece', async () => {
    const opaque = tokens.generateOpaqueToken();
    refreshTokens.findOneBy.mockResolvedValue({
      id: opaque.id,
      userId: user.id,
      familyId: 'familia',
      tokenHash: tokens.hashSecret(opaque.secret),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: new Date(),
    });

    await expect(service.refresh(opaque.value)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(refreshTokens.update).toHaveBeenCalledWith(
      expect.objectContaining({ familyId: 'familia' }),
      expect.objectContaining({ revokedAt: expect.any(Date) }),
    );
  });

  it.each([undefined, 'lixo', 'a.b'])(
    'rejeita refresh token malformado: %s',
    async (raw) => {
      await expect(service.refresh(raw)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(refreshTokens.findOneBy).not.toHaveBeenCalled();
    },
  );
});
