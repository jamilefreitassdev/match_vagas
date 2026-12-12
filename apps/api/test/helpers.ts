import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { Job } from '../src/modules/jobs/job.entity.js';
import { setupApp } from '../src/setup-app.js';

export type TestApp = INestApplication<App>;

export async function createTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<TestApp>({ bodyParser: false });
  setupApp(app);
  await app.init();
  return app;
}

export async function resetDatabase(app: TestApp): Promise<void> {
  await app
    .get(DataSource)
    .query(
      'TRUNCATE TABLE resumes, refresh_tokens, jobs, users RESTART IDENTITY CASCADE',
    );
}

export async function insertJobs(
  app: TestApp,
  jobs: Partial<Job>[],
): Promise<Job[]> {
  const repository = app.get(DataSource).getRepository(Job);
  return repository.save(
    jobs.map((job, index) =>
      repository.create({
        source: 'test',
        externalId: `job-${index}`,
        title: 'Vaga',
        company: 'Empresa',
        location: null,
        remote: false,
        url: 'https://example.com/vaga',
        description: 'Descrição',
        skills: [],
        optionalSkills: [],
        seniority: null,
        publishedAt: new Date(Date.UTC(2026, 11, 1 + index)),
        ...job,
      }),
    ),
  );
}

export const VALID_PASSWORD = 'senhaSegura123';

export async function registerUser(
  app: TestApp,
  email = 'ana@example.com',
): Promise<{ accessToken: string; cookie: string }> {
  const response = await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ email, name: 'Ana', password: VALID_PASSWORD })
    .expect(201);
  return {
    accessToken: response.body.accessToken,
    cookie: extractCookie(response),
  };
}

export function extractCookie(response: request.Response): string {
  const header = response.headers['set-cookie'] as unknown as
    string[] | undefined;
  const cookie = header?.find((value) => value.startsWith('rv_refresh='));
  if (!cookie) throw new Error('Cookie de refresh ausente');
  return cookie.split(';')[0];
}
