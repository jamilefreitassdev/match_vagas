import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Repository } from 'typeorm';
import type { AppConfigService } from '../../config/app-config.service.js';
import { type User, UserRole } from '../users/user.entity.js';
import type { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import { PasswordService } from './password.service.js';
import type { RefreshToken } from './refresh-token.entity.js';
import { TokenService } from './token.service.js';

const config = {
  get: (key: string) =>
    ({
      JWT_ACCESS_SECRET: 'segredo-de-teste-com-mais-de-trinta-e-dois-chars',
      JWT_ACCESS_TTL_SECONDS: 900,
      REFRESH_TOKEN_TTL_DAYS: 7,
    })[key],
} as unknown as AppConfigService;

function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'ana@example.com',
    name: 'Ana',
    passwordHash: '',
    role: UserRole.User,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('AuthService', () => {
  const passwords = new PasswordService();
  const tokens = new TokenService(new JwtService(), config);
  let users: {
    findByEmail: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  let refreshTokens: {
    insert: ReturnType<typeof vi.fn>;
    findOneBy: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let service: AuthService;

  beforeEach(() => {
    users = { findByEmail: vi.fn(), findById: vi.fn(), create: vi.fn() };
    refreshTokens = {
      insert: vi.fn(),
      findOneBy: vi.fn(),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    service = new AuthService(
      users as unknown as UsersService,
      passwords,
      tokens,
      config,
      refreshTokens as unknown as Repository<RefreshToken>,
    );
  });

  it('salva apenas o hash argon2id da senha', async () => {
    users.findByEmail.mockResolvedValue(null);
    users.create.mockImplementation((input: Partial<User>) => buildUser(input));

    await service.register({
      email: 'ana@example.com',
      name: 'Ana',
      password: 'senhaSegura123',
    });

    const { passwordHash } = users.create.mock.calls[0][0] as {
      passwordHash: string;
    };
    expect(passwordHash).toMatch(/^\$argon2id\$/);
    expect(passwordHash).not.toContain('senhaSegura123');
  });

  it('recusa e-mail já cadastrado', async () => {
    users.findByEmail.mockResolvedValue(buildUser());
    await expect(
      service.register({
        email: 'ana@example.com',
        name: 'Ana',
        password: 'senhaSegura123',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('guarda o refresh token apenas como hash', async () => {
    users.findByEmail.mockResolvedValue(
      buildUser({ passwordHash: await passwords.hash('senhaSegura123') }),
    );

    const session = await service.login({
      email: 'ana@example.com',
      password: 'senhaSegura123',
    });

    const stored = refreshTokens.insert.mock.calls[0][0] as {
      tokenHash: string;
    };
    const secret = session.refreshToken.split('.')[1];
    expect(stored.tokenHash).toBe(tokens.hashSecret(secret));
    expect(stored.tokenHash).not.toContain(secret);
    await expect(
      tokens.verifyAccessToken(session.accessToken),
    ).resolves.toMatchObject({
      sub: buildUser().id,
    });
  });

  it('revoga a família inteira quando um token já usado reaparece', async () => {
    const opaque = tokens.generateOpaqueToken();
    refreshTokens.findOneBy.mockResolvedValue({
      id: opaque.id,
      userId: buildUser().id,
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
