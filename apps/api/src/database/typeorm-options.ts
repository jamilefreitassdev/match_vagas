import type { DataSourceOptions } from 'typeorm';
import { RefreshToken } from '../modules/auth/refresh-token.entity.js';
import { Job } from '../modules/jobs/job.entity.js';
import { Resume } from '../modules/resumes/resume.entity.js';
import { User } from '../modules/users/user.entity.js';
import { InitialSchema1765497600000 } from './migrations/1765497600000-initial-schema.js';

export const ENTITIES = [User, RefreshToken, Job, Resume];
export const MIGRATIONS = [InitialSchema1765497600000];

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
