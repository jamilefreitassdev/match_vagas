import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import { AppConfigService } from '../../config/app-config.service.js';
import type { UserRole } from '../users/user.entity.js';

export interface AccessTokenPayload {
  sub: string;
  role: UserRole;
}

export interface OpaqueToken {
  id: string;
  secret: string;
  value: string;
}

export const JWT_ISSUER = 'match-vagas-api';
export const JWT_AUDIENCE = 'match-vagas-web';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  signAccessToken(payload: AccessTokenPayload): Promise<string> {
    return this.jwt.signAsync(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      expiresIn: this.config.get('JWT_ACCESS_TTL_SECONDS'),
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  async verifyAccessToken(token: string): Promise<AccessTokenPayload> {
    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
        algorithms: ['HS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      return { sub: payload.sub, role: payload.role };
    } catch {
      throw new UnauthorizedException('Token inválido ou expirado');
    }
  }

  generateOpaqueToken(): OpaqueToken {
    const id = randomUUID();
    const secret = randomBytes(32).toString('base64url');
    return { id, secret, value: `${id}.${secret}` };
  }

  parseOpaqueToken(value: string): { id: string; secret: string } | null {
    const match = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/.exec(value);
    return match ? { id: match[1], secret: match[2] } : null;
  }

  hashSecret(secret: string): string {
    return createHash('sha256').update(secret).digest('hex');
  }

  secretMatches(secret: string, expectedHash: string): boolean {
    const actual = Buffer.from(this.hashSecret(secret), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return (
      actual.length === expected.length && timingSafeEqual(actual, expected)
    );
  }
}
