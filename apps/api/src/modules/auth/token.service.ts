import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  generateOpaqueToken,
  hashMatches,
  type OpaqueToken,
  parseOpaqueToken,
  sha256Hex,
  UUID_V4_PATTERN,
} from '../../common/crypto/tokens.js';
import { AppConfigService } from '../../config/app-config.service.js';

export interface AccessTokenPayload {
  sub: string;
  passwordVersion: number;
}

export const UUID_PATTERN = UUID_V4_PATTERN;
export const JWT_ISSUER = 'match-vagas-api';
export const JWT_AUDIENCE = 'match-vagas-web';
export const TWO_FACTOR_AUDIENCE = 'match-vagas-2fa';
const TWO_FACTOR_TTL_SECONDS = 300;
const INVALID_TOKEN = 'Token inválido ou expirado';

interface VerifiedClaims {
  sub: string;
  pwv?: unknown;
}

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return this.sign(
      { sub: payload.sub, pwv: payload.passwordVersion },
      JWT_AUDIENCE,
      this.config.get('JWT_ACCESS_TTL_SECONDS'),
    );
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    const claims = await this.verify(token, JWT_AUDIENCE);
    if (typeof claims.pwv !== 'number')
      throw new UnauthorizedException(INVALID_TOKEN);
    return { sub: claims.sub, passwordVersion: claims.pwv };
  }

  signTwoFactorChallenge(userId: string): Promise<string> {
    return this.sign(
      { sub: userId },
      TWO_FACTOR_AUDIENCE,
      TWO_FACTOR_TTL_SECONDS,
    );
  }

  async verifyTwoFactorChallenge(token: string): Promise<string> {
    return (await this.verify(token, TWO_FACTOR_AUDIENCE)).sub;
  }

  generateOpaqueToken(): OpaqueToken {
    return generateOpaqueToken();
  }

  parseOpaqueToken(value: string): { id: string; secret: string } | null {
    return parseOpaqueToken(value);
  }

  hashSecret(secret: string): string {
    return sha256Hex(secret);
  }

  secretMatches(secret: string, expectedHash: string): boolean {
    return hashMatches(secret, expectedHash);
  }

  private sign(
    payload: object,
    audience: string,
    expiresIn: number,
  ): Promise<string> {
    return this.jwt.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      expiresIn,
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience,
    });
  }

  private async verify(
    token: string,
    audience: string,
  ): Promise<VerifiedClaims> {
    try {
      const claims = await this.jwt.verifyAsync<{
        sub?: unknown;
        pwv?: unknown;
      }>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience,
      });
      if (typeof claims.sub !== 'string' || !UUID_V4_PATTERN.test(claims.sub)) {
        throw new Error('sub inválido');
      }
      return { sub: claims.sub, pwv: claims.pwv };
    } catch {
      throw new UnauthorizedException(INVALID_TOKEN);
    }
  }
}
