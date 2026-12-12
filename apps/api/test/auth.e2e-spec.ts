import request from 'supertest';
import {
  createTestApp,
  extractCookie,
  registerUser,
  resetDatabase,
  type TestApp,
  VALID_PASSWORD,
} from './helpers.js';

describe('Auth (e2e)', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await createTestApp();
    await resetDatabase(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it('cadastra, retorna access token e define cookie httpOnly', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'Ana@Example.com ',
        name: 'Ana',
        password: VALID_PASSWORD,
      })
      .expect(201);

    expect(response.body.user).toMatchObject({
      email: 'ana@example.com',
      role: 'user',
    });
    expect(response.body.user).not.toHaveProperty('passwordHash');
    expect(response.body.accessToken).toEqual(expect.any(String));

    const cookie = (response.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/auth/);
  });

  it('rejeita senha fraca e campos desconhecidos', async () => {
    const weak = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'ana@example.com', name: 'Ana', password: 'curta' })
      .expect(400);
    expect(weak.body.message).toEqual(
      expect.arrayContaining(['A senha deve ter entre 10 e 128 caracteres']),
    );

    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        email: 'ana@example.com',
        name: 'Ana',
        password: VALID_PASSWORD,
        role: 'admin',
      })
      .expect(400);
  });

  it('impede cadastro duplicado', async () => {
    await registerUser(app);
    await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ email: 'ana@example.com', name: 'Ana', password: VALID_PASSWORD })
      .expect(409);
  });

  it('faz login e responde com a mesma mensagem para e-mail ou senha errados', async () => {
    await registerUser(app);
    const server = app.getHttpServer();

    await request(server)
      .post('/api/auth/login')
      .send({ email: 'ana@example.com', password: VALID_PASSWORD })
      .expect(200);

    const wrongPassword = await request(server)
      .post('/api/auth/login')
      .send({ email: 'ana@example.com', password: 'outraSenha123' })
      .expect(401);
    const unknownEmail = await request(server)
      .post('/api/auth/login')
      .send({ email: 'nao@existe.com', password: VALID_PASSWORD })
      .expect(401);

    expect(wrongPassword.body.message).toBe(unknownEmail.body.message);
  });

  it('protege rotas privadas e aceita token válido', async () => {
    const server = app.getHttpServer();
    await request(server).get('/api/auth/me').expect(401);
    await request(server)
      .get('/api/auth/me')
      .set('Authorization', 'Bearer invalido')
      .expect(401);

    const { accessToken } = await registerUser(app);
    const me = await request(server)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(me.body.email).toBe('ana@example.com');
  });

  it('rotaciona o refresh token e revoga a família ao detectar reuso', async () => {
    const server = app.getHttpServer();
    const { cookie: first } = await registerUser(app);

    const rotated = await request(server)
      .post('/api/auth/refresh')
      .set('Cookie', first)
      .expect(200);
    const second = extractCookie(rotated);
    expect(second).not.toBe(first);

    await request(server)
      .post('/api/auth/refresh')
      .set('Cookie', first)
      .expect(401);
    await request(server)
      .post('/api/auth/refresh')
      .set('Cookie', second)
      .expect(401);
  });

  it('bloqueia refresh vindo de origem não permitida', async () => {
    const { cookie } = await registerUser(app);
    await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .set('Origin', 'https://site-malicioso.com')
      .expect(403);
  });

  it('invalida a sessão no logout', async () => {
    const server = app.getHttpServer();
    const { cookie } = await registerUser(app);

    await request(server)
      .post('/api/auth/logout')
      .set('Cookie', cookie)
      .expect(204);
    await request(server)
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
  });

  it('exclui a conta mediante senha e invalida as sessões', async () => {
    const server = app.getHttpServer();
    const { accessToken, cookie } = await registerUser(app);
    const auth = { Authorization: `Bearer ${accessToken}` };

    await request(server)
      .delete('/api/auth/me')
      .set(auth)
      .send({ password: 'senhaErrada123' })
      .expect(401);
    await request(server)
      .delete('/api/auth/me')
      .set(auth)
      .send({ password: VALID_PASSWORD })
      .expect(204);

    await request(server)
      .post('/api/auth/refresh')
      .set('Cookie', cookie)
      .expect(401);
    await request(server)
      .post('/api/auth/login')
      .send({ email: 'ana@example.com', password: VALID_PASSWORD })
      .expect(401);
  });

  it('limita tentativas de login', async () => {
    const server = app.getHttpServer();
    const attempt = () =>
      request(server)
        .post('/api/auth/login')
        .send({ email: 'x@example.com', password: 'qualquer' });

    for (let i = 0; i < 5; i++) await attempt().expect(401);
    await attempt().expect(429);
  });
});
