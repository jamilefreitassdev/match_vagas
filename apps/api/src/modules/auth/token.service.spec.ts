import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AppConfigService } from '../../config/app-config.service.js';
import { JWT_AUDIENCE, JWT_ISSUER, TokenService } from './token.service.js';

const SECRET = 'segredo-de-teste-com-mais-de-trinta-e-dois-chars';
const config = {
  get: (key: string) =>
    ({ JWT_ACCESS_SECRET: SECRET, JWT_ACCESS_TTL_SECONDS: 900 })[key],
} as unknown as AppConfigService;

describe('TokenService', () => {
  const jwt = new JwtService();
  const service = new TokenService(jwt, config);
  const sub = '11111111-1111-4111-8111-111111111111';

  it('assina e valida um token de acesso', async () => {
    const token = await service.signAccessToken({ sub, passwordVersion: 1 });
    await expect(service.verifyAccessToken(token)).resolves.toEqual({
      sub,
      passwordVersion: 1,
    });
  });

  it('separa tokens de acesso e desafios de 2FA', async () => {
    const challenge = await service.signTwoFactorChallenge(sub);
    const access = await service.signAccessToken({ sub, passwordVersion: 1 });
    await expect(service.verifyAccessToken(challenge)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(
      service.verifyTwoFactorChallenge(access),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(service.verifyTwoFactorChallenge(challenge)).resolves.toBe(
      sub,
    );
  });

  it.each([
    ['sub que não é UUID', { sub: "1' OR '1'='1", role: 'user' }, {}],
    ['emissor diferente', { sub, role: 'user' }, { issuer: 'outro' }],
    ['algoritmo HS512', { sub, role: 'user' }, { algorithm: 'HS512' as const }],
  ])('rejeita token com %s', async (_case, payload, options) => {
    const token = await jwt.signAsync(payload, {
      secret: SECRET,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: 600,
      ...options,
    });
    await expect(service.verifyAccessToken(token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('gera tokens opacos únicos e com 256 bits de entropia', () => {
    const tokens = new Set(
      Array.from({ length: 100 }, () => service.generateOpaqueToken().value),
    );
    expect(tokens.size).toBe(100);
    const { secret } = service.generateOpaqueToken();
    expect(Buffer.from(secret, 'base64url')).toHaveLength(32);
  });

  it.each([
    '',
    'abc.def',
    `${'0'.repeat(36)}.${'a'.repeat(43)}`,
    `11111111-1111-1111-8111-111111111111.${'a'.repeat(43)}`,
    `11111111-1111-4111-8111-111111111111.${'a'.repeat(42)}`,
    `11111111-1111-4111-8111-111111111111.${'a'.repeat(43)}\n`,
  ])('recusa token opaco malformado: %j', (value) => {
    expect(service.parseOpaqueToken(value)).toBeNull();
  });

  it('compara segredos em tempo constante e falha com hash de tamanho diferente', () => {
    const { secret } = service.generateOpaqueToken();
    expect(service.secretMatches(secret, service.hashSecret(secret))).toBe(
      true,
    );
    expect(service.secretMatches(secret, 'abcd')).toBe(false);
    expect(service.secretMatches('outro', service.hashSecret(secret))).toBe(
      false,
    );
  });
});
