import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import { IsNull, type Repository } from 'typeorm';
import { SecretBox } from '../../../common/crypto/secret-box.js';
import { sha256Hex } from '../../../common/crypto/tokens.js';
import { AppConfigService } from '../../../config/app-config.service.js';
import { User } from '../../users/user.entity.js';
import { RecoveryCode } from './recovery-code.entity.js';

export const RECOVERY_CODE_COUNT = 10;
const ISSUER = 'MatchVagas';
const PERIOD_SECONDS = 30;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
}

@Injectable()
export class TwoFactorService {
  private readonly box: SecretBox;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(RecoveryCode)
    private readonly codes: Repository<RecoveryCode>,
    config: AppConfigService,
  ) {
    this.box = new SecretBox(config.get('TOTP_ENCRYPTION_KEY'));
  }

  async startSetup(user: User): Promise<TwoFactorSetup> {
    if (user.totpEnabledAt) {
      throw new BadRequestException(
        'A verificação em duas etapas já está ativa',
      );
    }
    const secret = new Secret({ size: 20 });
    await this.users.update(
      { id: user.id },
      {
        totpPendingSecret: this.box.encrypt(
          secret.base32,
          this.context(user.id),
        ),
      },
    );
    return {
      secret: secret.base32,
      otpauthUrl: this.totp(secret, user.email).toString(),
    };
  }

  async enable(userId: string, code: string): Promise<string[]> {
    const user = await this.loadSecrets(userId);
    if (user.totpEnabledAt) {
      throw new BadRequestException(
        'A verificação em duas etapas já está ativa',
      );
    }
    if (!user.totpPendingSecret) {
      throw new BadRequestException('Inicie a configuração antes de ativar');
    }

    const secret = this.box.decrypt(
      user.totpPendingSecret,
      this.context(user.id),
    );
    const step = this.matchStep(secret, user.email, code);
    if (step === null) throw new BadRequestException('Código inválido');

    const recoveryCodes = Array.from(
      { length: RECOVERY_CODE_COUNT },
      generateRecoveryCode,
    );
    await this.users.manager.transaction(async (manager) => {
      await manager.update(
        User,
        { id: user.id },
        {
          totpSecret: user.totpPendingSecret,
          totpPendingSecret: null,
          totpEnabledAt: new Date(),
          totpLastStep: String(step),
        },
      );
      await manager.delete(RecoveryCode, { userId: user.id });
      await manager.insert(
        RecoveryCode,
        recoveryCodes.map((value) => ({
          userId: user.id,
          codeHash: hashRecoveryCode(value),
        })),
      );
    });
    return recoveryCodes;
  }

  async disable(userId: string): Promise<void> {
    await this.users.manager.transaction(async (manager) => {
      await manager.update(
        User,
        { id: userId },
        {
          totpSecret: null,
          totpPendingSecret: null,
          totpEnabledAt: null,
          totpLastStep: null,
        },
      );
      await manager.delete(RecoveryCode, { userId });
    });
  }

  async verify(userId: string, code: string): Promise<boolean> {
    const normalized = code.replace(/[\s-]/g, '').toUpperCase();
    if (/^\d{6}$/.test(normalized)) return this.verifyTotp(userId, normalized);
    if (/^[A-Z0-9]{10}$/.test(normalized))
      return this.useRecoveryCode(userId, normalized);
    return false;
  }

  async remainingRecoveryCodes(userId: string): Promise<number> {
    return this.codes.countBy({ userId, usedAt: IsNull() });
  }

  private async verifyTotp(userId: string, code: string): Promise<boolean> {
    const user = await this.loadSecrets(userId);
    if (!user.totpEnabledAt || !user.totpSecret) return false;

    const secret = this.box.decrypt(user.totpSecret, this.context(user.id));
    const step = this.matchStep(secret, user.email, code);
    if (step === null) return false;

    const result = await this.users
      .createQueryBuilder()
      .update(User)
      .set({ totpLastStep: String(step) })
      .where('id = :id', { id: user.id })
      .andWhere('(totp_last_step IS NULL OR totp_last_step < :step)', { step })
      .execute();
    return (result.affected ?? 0) > 0;
  }

  private async useRecoveryCode(
    userId: string,
    code: string,
  ): Promise<boolean> {
    const result = await this.codes.update(
      { userId, codeHash: hashRecoveryCode(code), usedAt: IsNull() },
      { usedAt: new Date() },
    );
    return (result.affected ?? 0) > 0;
  }

  private matchStep(
    base32: string,
    email: string,
    code: string,
  ): number | null {
    const totp = this.totp(Secret.fromBase32(base32), email);
    const delta = totp.validate({ token: code, window: 1 });
    if (delta === null) return null;
    return Math.floor(Date.now() / 1000 / PERIOD_SECONDS) + delta;
  }

  private totp(secret: Secret, email: string): TOTP {
    return new TOTP({
      issuer: ISSUER,
      label: email,
      algorithm: 'SHA1',
      digits: 6,
      period: PERIOD_SECONDS,
      secret,
    });
  }

  private async loadSecrets(userId: string): Promise<User> {
    const user = await this.users
      .createQueryBuilder('user')
      .addSelect([
        'user.totpSecret',
        'user.totpPendingSecret',
        'user.totpLastStep',
      ])
      .where('user.id = :id', { id: userId })
      .getOne();
    if (!user) throw new BadRequestException('Conta não encontrada');
    return user;
  }

  private context(userId: string): string {
    return `totp:${userId}`;
  }
}

function generateRecoveryCode(): string {
  const bytes = randomBytes(10);
  const chars = Array.from(
    bytes,
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length],
  ).join('');
  return `${chars.slice(0, 5)}-${chars.slice(5)}`;
}

function hashRecoveryCode(code: string): string {
  return sha256Hex(code.replace(/[\s-]/g, '').toUpperCase());
}
