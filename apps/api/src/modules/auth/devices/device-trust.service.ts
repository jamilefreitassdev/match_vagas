import { Injectable } from '@nestjs/common';
import {
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { sha256Hex } from '../../../common/crypto/tokens.js';
import { AppConfigService } from '../../../config/app-config.service.js';

export const DEVICE_COOKIE = 'rv_device';
export const DEVICE_COOKIE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;

@Injectable()
export class DeviceTrustService {
  private readonly key: Buffer;

  constructor(config: AppConfigService) {
    this.key = Buffer.from(
      hkdfSync(
        'sha256',
        config.get('JWT_ACCESS_SECRET'),
        'match-vagas',
        'device-cookie',
        32,
      ),
    );
  }

  issue(email: string): string {
    const nonce = randomBytes(16).toString('base64url');
    return `${nonce}.${this.sign(email, nonce)}`;
  }

  isTrusted(email: string, cookie: unknown): boolean {
    if (typeof cookie !== 'string') return false;
    const match = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(cookie);
    if (!match) return false;
    const expected = Buffer.from(this.sign(email, match[1]!), 'base64url');
    const actual = Buffer.from(match[2]!, 'base64url');
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  }

  private sign(email: string, nonce: string): string {
    return createHmac('sha256', this.key)
      .update(`${sha256Hex(email.trim().toLowerCase())}.${nonce}`)
      .digest('base64url');
  }
}
