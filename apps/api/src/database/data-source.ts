import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { validateEnv } from '../config/env.schema.js';
import { buildDataSourceOptions } from './typeorm-options.js';

const env = validateEnv(process.env);

export default new DataSource(
  buildDataSourceOptions(env.DATABASE_URL, env.DATABASE_SSL),
);
