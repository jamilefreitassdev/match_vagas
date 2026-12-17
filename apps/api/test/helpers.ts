import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Redis } from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { REDIS_CLIENT } from '../src/common/redis/redis.module.js';
import { Job } from '../src/modules/jobs/job.entity.js';
import {
  MAIL_TRANSPORT,
  type MailMessage,
  type MemoryMailTransport,
} from '../src/modules/mail/mail-transport.js';
import { setupApp } from '../src/setup-app.js';

export type TestApp = INestApplication<App>;

export const VALID_PASSWORD = 'senhaSegura123';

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
  await app.get<Redis | null>(REDIS_CLIENT)?.flushdb();
  mailbox(app).sent.length = 0;
  await app
    .get(DataSource)
    .query(
      'TRUNCATE TABLE resumes, refresh_tokens, email_tokens, recovery_codes, jobs, users RESTART IDENTITY CASCADE',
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

export function mailbox(app: TestApp): MemoryMailTransport {
  return app.get<MemoryMailTransport>(MAIL_TRANSPORT);
}

export async function waitForMail(
  app: TestApp,
  to: string,
  subject: RegExp,
): Promise<MailMessage> {
  for (let i = 0; i < 50; i++) {
    const message = [...mailbox(app).sent]
      .reverse()
      .find((item) => item.to === to && subject.test(item.subject));
    if (message) return message;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(`Nenhum e-mail ${String(subject)} para ${to}`);
}

export function tokenFromMail(message: MailMessage): string {
  const match = /[?&]token=([^\s&]+)/.exec(message.text);
  if (!match) throw new Error('Link sem token');
  return decodeURIComponent(match[1]!);
}

export async function registerUnverified(
  app: TestApp,
  email = 'ana@example.com',
): Promise<string> {
  await request(app.getHttpServer())
    .post('/api/auth/register')
    .send({ email, name: 'Ana', password: VALID_PASSWORD })
    .expect(202);
  return tokenFromMail(await waitForMail(app, email, /Confirme/));
}

export interface TestSession {
  accessToken: string;
  cookie: string;
  deviceCookie: string;
}

export async function login(
  app: TestApp,
  email = 'ana@example.com',
  password = VALID_PASSWORD,
): Promise<TestSession> {
  const response = await request(app.getHttpServer())
    .post('/api/auth/login')
    .send({ email, password })
    .expect(200);
  return sessionFrom(response);
}

export function sessionFrom(response: request.Response): TestSession {
  return {
    accessToken: response.body.accessToken as string,
    cookie: extractCookie(response),
    deviceCookie: extractCookie(response, 'rv_device'),
  };
}

export async function registerUser(
  app: TestApp,
  email = 'ana@example.com',
): Promise<TestSession> {
  const token = await registerUnverified(app, email);
  await request(app.getHttpServer())
    .post('/api/auth/verify-email')
    .send({ token })
    .expect(204);
  return login(app, email);
}

export function extractCookie(
  response: request.Response,
  name = 'rv_refresh',
): string {
  const header = response.headers['set-cookie'] as unknown as
    string[] | undefined;
  const cookie = header?.find((value) => value.startsWith(`${name}=`));
  if (!cookie) throw new Error(`Cookie ${name} ausente`);
  return cookie.split(';')[0]!;
}
