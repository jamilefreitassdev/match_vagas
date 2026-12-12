import request from 'supertest';
import {
  createTestApp,
  insertJobs,
  registerUser,
  resetDatabase,
  type TestApp,
} from './helpers.js';

describe('Jobs e matching (e2e)', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await createTestApp();
    await resetDatabase(app);
    await insertJobs(app, [
      {
        title: 'Dev React Júnior',
        skills: ['react', 'typescript'],
        remote: true,
        seniority: 'junior',
      },
      {
        title: 'Dev Node Sênior',
        skills: ['nodejs', 'postgresql'],
        optionalSkills: ['docker'],
        seniority: 'senior',
      },
      {
        title: 'Fullstack 100%_off',
        company: 'Acme',
        skills: ['react', 'nodejs'],
        remote: true,
      },
    ]);
  });

  afterEach(async () => {
    await app.close();
  });

  it('lista vagas publicamente, das mais recentes para as mais antigas', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/jobs')
      .expect(200);
    expect(response.body.total).toBe(3);
    expect(response.body.items[0].title).toBe('Fullstack 100%_off');
    expect(response.body.items[0]).not.toHaveProperty('description');
  });

  it('filtra por stack, remoto e senioridade', async () => {
    const server = app.getHttpServer();
    const byStack = await request(server)
      .get('/api/jobs?stack=react,nodejs')
      .expect(200);
    expect(
      byStack.body.items.map((job: { title: string }) => job.title),
    ).toEqual(['Fullstack 100%_off']);

    const remote = await request(server)
      .get('/api/jobs?remote=true&seniority=junior')
      .expect(200);
    expect(remote.body.total).toBe(1);
  });

  it('trata curingas da busca como texto literal', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/jobs?q=100%25_')
      .expect(200);
    expect(response.body.total).toBe(1);

    const underscore = await request(app.getHttpServer())
      .get('/api/jobs?q=_')
      .expect(200);
    expect(underscore.body.total).toBe(1);
  });

  it('expõe o catálogo de skills publicamente', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/skills')
      .expect(200);
    expect(response.body).toEqual(
      expect.arrayContaining([
        { id: 'react', label: 'React', category: 'frontend' },
      ]),
    );
  });

  it('valida parâmetros de consulta', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/jobs?stack=cobol-quantico').expect(400);
    await request(server).get('/api/jobs?pageSize=500').expect(400);
    await request(server).get('/api/jobs/nao-e-uuid').expect(400);
  });

  it('calcula compatibilidade com base no currículo', async () => {
    const server = app.getHttpServer();
    const { accessToken } = await registerUser(app);
    const auth = { Authorization: `Bearer ${accessToken}` };

    await request(server).get('/api/me/matches').set(auth).expect(404);

    const resume = await request(server)
      .put('/api/me/resume')
      .set(auth)
      .send({
        content:
          'Desenvolvedora júnior com projetos em React, TypeScript e Node.js. Conhecimento em Git e testes automatizados.',
      })
      .expect(200);
    expect(resume.body.skills).toEqual(
      expect.arrayContaining(['react', 'typescript', 'nodejs']),
    );
    expect(resume.body.seniority).toBe('junior');

    const matches = await request(server)
      .get('/api/me/matches')
      .set(auth)
      .expect(200);
    const scores = matches.body.items.map(
      (item: { job: { title: string }; match: { score: number } }) => [
        item.job.title,
        item.match.score,
      ],
    );
    expect(scores).toEqual([
      ['Fullstack 100%_off', 100],
      ['Dev React Júnior', 100],
      ['Dev Node Sênior', 32],
    ]);

    const filtered = await request(server)
      .get('/api/me/matches?minScore=50&remote=true')
      .set(auth)
      .expect(200);
    expect(filtered.body.total).toBe(2);

    const jobId = matches.body.items[2].job.id as string;
    const single = await request(server)
      .get(`/api/jobs/${jobId}/match`)
      .set(auth)
      .expect(200);
    expect(single.body).toMatchObject({
      matchedSkills: ['nodejs'],
      missingSkills: ['postgresql'],
      missingOptionalSkills: ['docker'],
      seniorityFit: 'above',
    });
  });

  it('permite apagar o currículo', async () => {
    const server = app.getHttpServer();
    const { accessToken } = await registerUser(app);
    const auth = { Authorization: `Bearer ${accessToken}` };

    await request(server)
      .put('/api/me/resume')
      .set(auth)
      .send({ content: 'x'.repeat(60), skills: ['react'] })
      .expect(200);
    await request(server).delete('/api/me/resume').set(auth).expect(204);
    await request(server).get('/api/me/resume').set(auth).expect(404);
  });

  it('restringe a coleta manual a administradores', async () => {
    const { accessToken } = await registerUser(app);
    await request(app.getHttpServer())
      .post('/api/admin/ingestion/run')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(403);
  });
});
