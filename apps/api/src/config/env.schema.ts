import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true');

const csv = z.string().transform((value) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean),
);

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_SSL: booleanString.default(false),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET precisa ter pelo menos 32 caracteres')
    .refine((value) => !/troque|change-?me|exemplo|example/i.test(value), {
      message: 'JWT_ACCESS_SECRET ainda está com o valor de exemplo',
    })
    .refine((value) => new Set(value).size >= 10, {
      message: 'JWT_ACCESS_SECRET tem pouca variedade de caracteres',
    }),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),

  TOTP_ENCRYPTION_KEY: z
    .string()
    .refine((value) => Buffer.from(value, 'base64url').length === 32, {
      message:
        'TOTP_ENCRYPTION_KEY deve ter 32 bytes em base64url (gere com randomBytes(32))',
    }),

  APP_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }).optional(),
  MAIL_FROM: z.string().default('MatchVagas <nao-responda@matchvagas.local>'),

  CORS_ORIGINS: csv.default(['http://localhost:5173']),
  TRUST_PROXY: booleanString.default(false),

  INGESTION_ENABLED: booleanString.default(true),
  INGESTION_CRON: z.string().default('0 */6 * * *'),
  GITHUB_TOKEN: z.string().optional(),
  HTTP_USER_AGENT: z
    .string()
    .default('MatchVagas/1.0 (+https://github.com/match-vagas)'),
});

export const refinedEnvSchema = envSchema.superRefine((env, ctx) => {
  if (env.NODE_ENV === 'production' && !env.SMTP_URL) {
    ctx.addIssue({
      code: 'custom',
      path: ['SMTP_URL'],
      message: 'SMTP_URL é obrigatório em produção para enviar e-mails',
    });
  }
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const withoutBlanks = Object.fromEntries(
    Object.entries(raw).filter(([, value]) => value !== ''),
  );
  const result = refinedEnvSchema.safeParse(withoutBlanks);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${issues}`);
  }
  return result.data;
}
