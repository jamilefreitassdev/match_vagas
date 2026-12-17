import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, type Repository } from 'typeorm';
import {
  generateOpaqueToken,
  hashMatches,
  parseOpaqueToken,
  sha256Hex,
} from '../../../common/crypto/tokens.js';
import { EmailToken, type EmailTokenPurpose } from './email-token.entity.js';

export const EMAIL_TOKEN_TTL_MS: Record<EmailTokenPurpose, number> = {
  verify_email: 24 * 60 * 60 * 1000,
  reset_password: 30 * 60 * 1000,
};

const INVALID_LINK = 'Link inválido ou expirado. Peça um novo.';

@Injectable()
export class EmailTokenService {
  constructor(
    @InjectRepository(EmailToken)
    private readonly tokens: Repository<EmailToken>,
  ) {}

  async issue(userId: string, purpose: EmailTokenPurpose): Promise<string> {
    await this.tokens.update(
      { userId, purpose, usedAt: IsNull() },
      { usedAt: new Date() },
    );

    const token = generateOpaqueToken();
    await this.tokens.insert({
      id: token.id,
      userId,
      purpose,
      tokenHash: sha256Hex(token.secret),
      expiresAt: new Date(Date.now() + EMAIL_TOKEN_TTL_MS[purpose]),
      usedAt: null,
    });
    return token.value;
  }

  async consume(rawToken: string, purpose: EmailTokenPurpose): Promise<string> {
    const parsed = parseOpaqueToken(rawToken);
    if (!parsed) throw new BadRequestException(INVALID_LINK);

    const stored = await this.tokens.findOneBy({ id: parsed.id, purpose });
    if (
      !stored ||
      stored.usedAt ||
      stored.expiresAt.getTime() <= Date.now() ||
      !hashMatches(parsed.secret, stored.tokenHash)
    ) {
      throw new BadRequestException(INVALID_LINK);
    }

    const result = await this.tokens.update(
      { id: stored.id, usedAt: IsNull() },
      { usedAt: new Date() },
    );
    if (!result.affected) throw new BadRequestException(INVALID_LINK);
    return stored.userId;
  }
}
