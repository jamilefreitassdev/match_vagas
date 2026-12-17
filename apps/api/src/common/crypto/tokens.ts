import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';

export const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const OPAQUE_PATTERN =
  /^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/;

export interface OpaqueToken {
  id: string;
  secret: string;
  value: string;
}

export function generateOpaqueToken(): OpaqueToken {
  const id = randomUUID();
  const secret = randomBytes(32).toString('base64url');
  return { id, secret, value: `${id}.${secret}` };
}

export function parseOpaqueToken(
  value: unknown,
): { id: string; secret: string } | null {
  if (typeof value !== 'string') return null;
  const match = OPAQUE_PATTERN.exec(value);
  return match ? { id: match[1]!, secret: match[2]! } : null;
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hashMatches(value: string, expectedHex: string): boolean {
  const actual = Buffer.from(sha256Hex(value), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
