import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import { type AuthSession, AuthService } from './auth.service.js';
import type { ChangePasswordDto, ResetPasswordDto } from './dto/account.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import { EmailTokenService } from './email-tokens/email-token.service.js';
import { LoginAttemptsService } from './login-attempts/login-attempts.service.js';
import { PasswordService } from './password.service.js';
import {
  type TwoFactorSetup,
  TwoFactorService,
} from './two-factor/two-factor.service.js';

@Injectable()
export class AccountService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly emailTokens: EmailTokenService,
    private readonly mail: MailService,
    private readonly auth: AuthService,
    private readonly attempts: LoginAttemptsService,
    private readonly twoFactor: TwoFactorService,
  ) {}

  async register(dto: RegisterDto): Promise<void> {
    const passwordHash = await this.passwords.hash(dto.password);
    const existing = await this.users.findByEmail(dto.email);

    if (existing) {
      await this.notifyExistingAccount(
        existing.id,
        existing.email,
        existing.name,
        existing.emailVerifiedAt,
      );
      return;
    }

    try {
      const user = await this.users.create({
        email: dto.email,
        name: dto.name,
        passwordHash,
      });
      const token = await this.emailTokens.issue(user.id, 'verify_email');
      this.mail.sendEmailVerification(user.email, user.name, token);
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }

  async verifyEmail(token: string): Promise<void> {
    const userId = await this.emailTokens.consume(token, 'verify_email');
    await this.users.markEmailVerified(userId);
  }

  async resendVerification(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user || user.emailVerifiedAt) return;
    const token = await this.emailTokens.issue(user.id, 'verify_email');
    this.mail.sendEmailVerification(user.email, user.name, token);
  }

  async requestPasswordReset(email: string): Promise<void> {
    const user = await this.users.findByEmail(email);
    if (!user) return;
    const token = await this.emailTokens.issue(user.id, 'reset_password');
    this.mail.sendPasswordReset(user.email, user.name, token);
  }

  async resetPassword(dto: ResetPasswordDto): Promise<void> {
    const userId = await this.emailTokens.consume(dto.token, 'reset_password');
    const user = await this.users.findById(userId);
    if (!user)
      throw new BadRequestException('Link inválido ou expirado. Peça um novo.');

    await this.users.updatePassword(
      user.id,
      await this.passwords.hash(dto.password),
    );
    await this.users.markEmailVerified(user.id);
    await this.auth.revokeAllSessions(user.id);
    await this.attempts.reset(user.email);
    this.mail.sendPasswordChanged(user.email, user.name);
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<AuthSession> {
    const user = await this.requireUserWithPassword(
      userId,
      dto.currentPassword,
    );
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'A nova senha precisa ser diferente da atual',
      );
    }

    await this.users.updatePassword(
      user.id,
      await this.passwords.hash(dto.newPassword),
    );
    await this.auth.revokeAllSessions(user.id);
    this.mail.sendPasswordChanged(user.email, user.name);

    const updated = await this.users.findById(user.id);
    return this.auth.startSession(updated!);
  }

  async startTwoFactorSetup(
    userId: string,
    password: string,
  ): Promise<TwoFactorSetup> {
    const user = await this.requireUserWithPassword(userId, password);
    return this.twoFactor.startSetup(user);
  }

  async enableTwoFactor(userId: string, code: string): Promise<string[]> {
    const recoveryCodes = await this.twoFactor.enable(userId, code);
    const user = await this.users.findById(userId);
    if (user) this.mail.sendTwoFactorChanged(user.email, user.name, true);
    return recoveryCodes;
  }

  async disableTwoFactor(
    userId: string,
    password: string,
    code: string,
  ): Promise<void> {
    const user = await this.requireUserWithPassword(userId, password);
    if (!user.totpEnabledAt) {
      throw new BadRequestException(
        'A verificação em duas etapas não está ativa',
      );
    }
    if (!(await this.twoFactor.verify(user.id, code))) {
      throw new UnauthorizedException('Código inválido ou já utilizado');
    }
    await this.twoFactor.disable(user.id);
    this.mail.sendTwoFactorChanged(user.email, user.name, false);
  }

  async deleteAccount(userId: string, password: string): Promise<void> {
    const user = await this.requireUserWithPassword(userId, password);
    await this.users.remove(user.id);
  }

  private async requireUserWithPassword(userId: string, password: string) {
    const user = await this.users.findById(userId);
    if (!user) throw new UnauthorizedException('Sessão inválida ou expirada');
    if (!(await this.passwords.verify(user.passwordHash, password))) {
      throw new UnauthorizedException('Senha incorreta');
    }
    return user;
  }

  private async notifyExistingAccount(
    id: string,
    email: string,
    name: string,
    verifiedAt: Date | null,
  ): Promise<void> {
    if (verifiedAt) {
      this.mail.sendAccountAlreadyExists(email, name);
      return;
    }
    const token = await this.emailTokens.issue(id, 'verify_email');
    this.mail.sendEmailVerification(email, name, token);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23505'
  );
}
