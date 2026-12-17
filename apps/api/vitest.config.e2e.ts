import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    fileParallelism: false,
    hookTimeout: 30_000,
    testTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgres://matchvagas:matchvagas@localhost:5432/matchvagas_test',
      JWT_ACCESS_SECRET: 'e2e-secret-com-pelo-menos-trinta-e-dois-caracteres',
      CORS_ORIGINS: 'http://localhost:5173',
      INGESTION_ENABLED: 'false',
      TRUST_PROXY: 'true',
      TOTP_ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY',
      APP_URL: 'http://localhost:5173',
      SMTP_URL: '',
      REDIS_URL: process.env.REDIS_URL ?? '',
    },
  },
});
