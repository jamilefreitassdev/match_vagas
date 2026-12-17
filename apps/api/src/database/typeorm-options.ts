import type { DataSourceOptions } from 'typeorm';
import { RefreshToken } from '../modules/auth/refresh-token.entity.js';
import { Job } from '../modules/jobs/job.entity.js';
import { Resume } from '../modules/resumes/resume.entity.js';
import { User } from '../modules/users/user.entity.js';
import { AccountSecurity1765584000000 } from './migrations/1765584000000-account-security.js';
import { InitialSchema1765497600000 } from './migrations/1765497600000-initial-schema.js';
import { EmailToken } from '../modules/auth/email-tokens/email-token.entity.js';
import { RecoveryCode } from '../modules/auth/two-factor/recovery-code.entity.js';

export const ENTITIES = [
  User,
  RefreshToken,
  Job,
  Resume,
  EmailToken,
  RecoveryCode,
];
export const MIGRATIONS = [
  InitialSchema1765497600000,
  AccountSecurity1765584000000,
];

export function buildDataSourceOptions(
  url: string,
  ssl: boolean,
): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    ssl: ssl ? { rejectUnauthorized: true } : false,
    entities: ENTITIES,
    migrations: MIGRATIONS,
    migrationsTableName: 'migrations',
    synchronize: false,
  };
}
