import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import { AppConfigService } from '../../config/app-config.service.js';
import type { User } from '../users/user.entity.js';
import { type PublicUser, UsersService } from '../users/users.service.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { PasswordService } from './password.service.js';
import { RefreshToken } from './refresh-token.entity.js';
import { TokenService } from './token.service.js';

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

const INVALID_CREDENTIALS = 'E-mail ou senha inválidos';
const INVALID_SESSION = 'Sessão inválida ou expirada';
const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly config: AppConfigService,
    @InjectRepository(RefreshToken)
    private readonly refreshTokens: Repository<RefreshToken>,
  ) {}

  async register(dto: RegisterDto): Promise<AuthSession> {
    if (await this.users.findByEmail(dto.email)) {
      throw new ConflictException('E-mail já cadastrado');
    }
    const passwordHash = await this.passwords.hash(dto.password);
    const user = await this.users.create({
      email: dto.email,
      name: dto.name,
      passwordHash,
    });
    return this.startSession(user);
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const user = await this.users.findByEmail(dto.email);
    if (!user) {
      await this.passwords.simulateVerify(dto.password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const valid = await this.passwords.verify(user.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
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
    if (!user) {
      throw new UnauthorizedException(INVALID_SESSION);
    }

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

  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException(INVALID_SESSION);
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Senha incorreta');
    }
    await this.users.remove(user.id);
  }

  async me(userId: string): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException(INVALID_SESSION);
    return UsersService.toPublic(user);
  }

  private startSession(user: User): Promise<AuthSession> {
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

    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      role: user.role,
    });

    return {
      user: UsersService.toPublic(user),
      accessToken,
      refreshToken: opaque.value,
      refreshTokenExpiresAt: expiresAt,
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
