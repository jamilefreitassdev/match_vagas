import type { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1765497600000 implements MigrationInterface {
  name = 'InitialSchema1765497600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);

    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(254) NOT NULL,
        name varchar(100) NOT NULL,
        password_hash varchar(255) NOT NULL,
        role varchar(16) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_users_email UNIQUE (email)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE refresh_tokens (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        family_id uuid NOT NULL,
        token_hash char(64) NOT NULL,
        expires_at timestamptz NOT NULL,
        revoked_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_refresh_tokens_user_id ON refresh_tokens (user_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_refresh_tokens_family_id ON refresh_tokens (family_id)`,
    );

    await queryRunner.query(`
      CREATE TABLE jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        source varchar(32) NOT NULL,
        external_id varchar(255) NOT NULL,
        title varchar(300) NOT NULL,
        company varchar(200) NOT NULL,
        location varchar(200),
        remote boolean NOT NULL DEFAULT false,
        url varchar(2048) NOT NULL CHECK (url ~* '^https?://'),
        description text NOT NULL,
        skills text[] NOT NULL DEFAULT '{}',
        optional_skills text[] NOT NULL DEFAULT '{}',
        seniority varchar(16),
        published_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT uq_jobs_source_external_id UNIQUE (source, external_id)
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_jobs_published_at ON jobs (published_at DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_jobs_skills ON jobs USING GIN (skills)`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_jobs_optional_skills ON jobs USING GIN (optional_skills)`,
    );

    await queryRunner.query(`
      CREATE TABLE resumes (
        user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        content text NOT NULL,
        declared_skills text[] NOT NULL DEFAULT '{}',
        skills text[] NOT NULL DEFAULT '{}',
        seniority varchar(16),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS resumes`);
    await queryRunner.query(`DROP TABLE IF EXISTS jobs`);
    await queryRunner.query(`DROP TABLE IF EXISTS refresh_tokens`);
    await queryRunner.query(`DROP TABLE IF EXISTS users`);
  }
}
