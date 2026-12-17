import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AppConfigService } from '../../config/app-config.service.js';
import { UserRole } from '../users/user.entity.js';
import type { UsersService } from '../users/users.service.js';
import { IS_PUBLIC_KEY, ROLES_KEY } from './auth.constants.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { OriginGuard } from './origin.guard.js';
import { RolesGuard } from './roles.guard.js';
import type { TokenService } from './token.service.js';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const PASSWORD_VERSION = 1_765_000_000_000;

function contextFor(
  request: Record<string, unknown>,
  metadata: Record<string, unknown> = {},
) {
  const handler = () => undefined;
  for (const [key, value] of Object.entries(metadata))
    Reflect.defineMetadata(key, value, handler);
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const tokens = { verifyAccessToken: vi.fn() };
  const users = { findById: vi.fn() };
  const guard = new JwtAuthGuard(
    new Reflector(),
    tokens as unknown as TokenService,
    users as unknown as UsersService,
  );

  beforeEach(() => {
    vi.resetAllMocks();
    tokens.verifyAccessToken.mockResolvedValue({
      sub: USER_ID,
      passwordVersion: PASSWORD_VERSION,
    });
  });

  it('libera rotas públicas sem token', async () => {
    await expect(
      guard.canActivate(contextFor({ headers: {} }, { [IS_PUBLIC_KEY]: true })),
    ).resolves.toBe(true);
    expect(tokens.verifyAccessToken).not.toHaveBeenCalled();
  });

  it.each([
    undefined,
    'token',
    'Basic abc',
    'Bearer',
    'Bearer a b',
    'bearer abc',
  ])('rejeita cabeçalho Authorization inválido: %s', async (authorization) => {
    await expect(
      guard.canActivate(contextFor({ headers: { authorization } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('usa o papel salvo no banco, não o do token', async () => {
    users.findById.mockResolvedValue({
      id: USER_ID,
      role: UserRole.User,
      passwordChangedAt: new Date(PASSWORD_VERSION),
    });
    const request: Record<string, unknown> = {
      headers: { authorization: 'Bearer abc' },
    };

    await guard.canActivate(contextFor(request));

    expect(request.user).toEqual({ id: USER_ID, role: UserRole.User });
  });

  it('rejeita token emitido antes da última troca de senha', async () => {
    users.findById.mockResolvedValue({
      id: USER_ID,
      role: UserRole.User,
      passwordChangedAt: new Date(PASSWORD_VERSION + 1),
    });
    await expect(
      guard.canActivate(
        contextFor({ headers: { authorization: 'Bearer abc' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejeita token de usuário que não existe mais', async () => {
    users.findById.mockResolvedValue(null);
    await expect(
      guard.canActivate(
        contextFor({ headers: { authorization: 'Bearer abc' } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  it('permite quando a rota não exige papel', () => {
    expect(
      guard.canActivate(contextFor({ user: { role: UserRole.User } })),
    ).toBe(true);
  });

  it('bloqueia quem não tem o papel exigido', () => {
    expect(() =>
      guard.canActivate(
        contextFor(
          { user: { role: UserRole.User } },
          { [ROLES_KEY]: [UserRole.Admin] },
        ),
      ),
    ).toThrow(ForbiddenException);
  });

  it('permite administradores', () => {
    expect(
      guard.canActivate(
        contextFor(
          { user: { role: UserRole.Admin } },
          { [ROLES_KEY]: [UserRole.Admin] },
        ),
      ),
    ).toBe(true);
  });
});

describe('OriginGuard', () => {
  const config = {
    get: () => ['http://localhost:5173'],
  } as unknown as AppConfigService;
  const guard = new OriginGuard(config);
  const check = (origin: string | undefined) =>
    guard.canActivate(
      contextFor({ headers: { origin, host: 'api.local:3000' } }),
    );

  it.each([undefined, 'http://localhost:5173', 'http://api.local:3000'])(
    'aceita %s',
    (origin) => {
      expect(check(origin)).toBe(true);
    },
  );

  it.each([
    'https://site-malicioso.com',
    'null',
    'http://localhost:5173.evil.com',
    'não é url',
  ])('recusa %s', (origin) => {
    expect(() => check(origin)).toThrow(ForbiddenException);
  });
});
