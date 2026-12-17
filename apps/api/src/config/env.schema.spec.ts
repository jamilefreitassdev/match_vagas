import { validateEnv } from './env.schema.js';

const base = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/db',
  JWT_ACCESS_SECRET: 'Zq8vN3kP0xR7wB2mT5yL9cH4jF6gD1sA',
  TOTP_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64url'),
};

describe('validateEnv', () => {
  it('aceita uma configuração válida e aplica padrões', () => {
    const env = validateEnv(base);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173']);
    expect(env.INGESTION_ENABLED).toBe(true);
  });

  it.each([
    ['curto', 'abc123'],
    [
      'valor de exemplo',
      'troque-por-um-segredo-aleatorio-com-pelo-menos-32-caracteres',
    ],
    ['pouca variedade', 'a'.repeat(40)],
  ])('recusa segredo JWT %s', (_case, secret) => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: secret })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it('recusa chave de criptografia do 2FA com tamanho errado', () => {
    expect(() =>
      validateEnv({
        ...base,
        TOTP_ENCRYPTION_KEY: Buffer.alloc(16).toString('base64url'),
      }),
    ).toThrow(/TOTP_ENCRYPTION_KEY/);
  });

  it('exige SMTP em produção', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(
      /SMTP_URL/,
    );
    expect(
      validateEnv({
        ...base,
        NODE_ENV: 'production',
        SMTP_URL: 'smtp://mail:25',
      }).SMTP_URL,
    ).toBe('smtp://mail:25');
  });

  it('recusa banco que não seja PostgreSQL', () => {
    expect(() =>
      validateEnv({ ...base, DATABASE_URL: 'mysql://localhost/db' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('trata variáveis vazias como ausentes', () => {
    expect(
      validateEnv({ ...base, REDIS_URL: '', GITHUB_TOKEN: '' }).REDIS_URL,
    ).toBeUndefined();
  });

  it('não inclui o valor do segredo na mensagem de erro', () => {
    expect(() =>
      validateEnv({ ...base, JWT_ACCESS_SECRET: 'segredo-vazado' }),
    ).toThrow(
      expect.objectContaining({
        message: expect.not.stringContaining('segredo-vazado'),
      }),
    );
  });
});
