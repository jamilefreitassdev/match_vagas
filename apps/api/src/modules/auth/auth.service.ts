import {
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { AppConfigService } from '../../config/app-config.service.js';
import type { User } from '../users/user.entity.js';
import { type PublicUser, UsersService } from '../users/users.service.js';
import { DeviceTrustService } from './devices/device-trust.service.js';
import type { LoginDto } from './dto/login.dto.js';
import { LoginAttemptsService } from './login-attempts/login-attempts.service.js';
import { PasswordService } from './password.service.js';
import { RefreshToken } from './refresh-token.entity.js';
import { TokenService } from './token.service.js';
import { TwoFactorService } from './two-factor/two-factor.service.js';

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  deviceToken: string;
}

export type LoginResult =
  | { kind: 'session'; session: AuthSession }
  | { kind: 'two-factor'; challengeToken: string };

export const EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED';
const INVALID_CREDENTIALS = 'E-mail ou senha inválidos';
const INVALID_SESSION = 'Sessão inválida ou expirada';
const INVALID_CODE = 'Código inválido ou já utilizado';
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly config: AppConfigService,
    private readonly attempts: LoginAttemptsService,
    private readonly devices: DeviceTrustService,
    private readonly twoFactor: TwoFactorService,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
  ) {}

  async login(dto: LoginDto, deviceCookie?: unknown): Promise<LoginResult> {
    await this.attempts.assertNotLocked(
      dto.email,
      this.devices.isTrusted(dto.email, deviceCookie),
    );

    const user = await this.users.findByEmail(dto.email);
    const valid = user
      ? await this.passwords.verify(user.passwordHash, dto.password)
      : await this.passwords.simulateVerify(dto.password).then(() => false);

    if (!user || !valid) {
      await this.attempts.registerFailure(dto.email);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({
        message:
          'Confirme seu e-mail antes de entrar. Enviamos um link para a sua caixa de entrada.',
        code: EMAIL_NOT_VERIFIED,
      });
    }

    if (user.totpEnabledAt) {
      return {
        kind: 'two-factor',
        challengeToken: await this.tokens.signTwoFactorChallenge(user.id),
      };
    }

    await this.attempts.reset(dto.email);
    return { kind: 'session', session: await this.startSession(user) };
  }

  async completeTwoFactorLogin(
    challengeToken: string,
    code: string,
    deviceCookie?: unknown,
  ): Promise<AuthSession> {
    const userId = await this.tokens.verifyTwoFactorChallenge(challengeToken);
    const user = await this.users.findById(userId);
    if (!user?.totpEnabledAt) throw new UnauthorizedException(INVALID_SESSION);

    await this.attempts.assertNotLocked(
      user.email,
      this.devices.isTrusted(user.email, deviceCookie),
    );

    if (!(await this.twoFactor.verify(user.id, code))) {
      await this.attempts.registerFailure(user.email);
      throw new UnauthorizedException(INVALID_CODE);
    }

    await this.attempts.reset(user.email);
    return this.startSession(user);
  }

  async refresh(rawToken: string | undefined): Promise<AuthSession> {
    const stored = await this.findStoredToken(rawToken);

    if (stored.revokedAt) {
      this.logger.warn(
        { userId: stored.userId, familyId: stored.familyId },
        'Reuso de refresh token detectado; revogando a família',
      );
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException(INVALID_SESSION);
    }
    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException(INVALID_SESSION);
    }

    const user = await this.users.findById(stored.userId);
    if (!user) throw new UnauthorizedException(INVALID_SESSION);

    const revoked = await this.refreshTokens.update(
      { id: stored.id, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
    if (!revoked.affected) {
      await this.revokeFamily(stored.familyId);
      throw new UnauthorizedException(INVALID_SESSION);
    }

    return this.issueSession(user, stored.familyId);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    try {
      const stored = await this.findStoredToken(rawToken);
      await this.revokeFamily(stored.familyId);
    } catch (error) {
      if (!(error instanceof UnauthorizedException)) throw error;
    }
  }

  async revokeAllSessions(userId: string): Promise<void> {
    await this.refreshTokens.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException(INVALID_SESSION);
    return UsersService.toPublic(user);
  }

  startSession(user: User): Promise<AuthSession> {
    return this.issueSession(user, crypto.randomUUID());
  }

  private async issueSession(
    user: User,
    familyId: string,
  ): Promise<AuthSession> {
    const opaque = this.tokens.generateOpaqueToken();
    const expiresAt = new Date(
      Date.now() + this.config.get('REFRESH_TOKEN_TTL_DAYS') * DAY_MS,
    );

    await this.refreshTokens.insert({
      id: opaque.id,
      userId: user.id,
      familyId,
      tokenHash: this.tokens.hashSecret(opaque.secret),
      expiresAt,
      revokedAt: null,
    });

    return {
      user: UsersService.toPublic(user),
      accessToken: await this.tokens.signAccessToken({
        sub: user.id,
        passwordVersion: user.passwordChangedAt.getTime(),
      }),
      refreshToken: opaque.value,
      refreshTokenExpiresAt: expiresAt,
      deviceToken: this.devices.issue(user.email),
    };
  }

  private async findStoredToken(
    rawToken: string | undefined,
  ): Promise<RefreshToken> {
    const parsed = rawToken ? this.tokens.parseOpaqueToken(rawToken) : null;
    if (!parsed) throw new UnauthorizedException(INVALID_SESSION);

    const stored = await this.refreshTokens.findOneBy({ id: parsed.id });
    if (
      !stored ||
      !this.tokens.secretMatches(parsed.secret, stored.tokenHash)
    ) {
      throw new UnauthorizedException(INVALID_SESSION);
    }
    return stored;
  }

  private async revokeFamily(familyId: string): Promise<void> {
    await this.refreshTokens.update(
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date() },
    );
  }
}
