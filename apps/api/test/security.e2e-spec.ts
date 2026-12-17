import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  createTestApp,
  insertJobs,
  registerUser,
  resetDatabase,
  type TestApp,
} from './helpers.js';

const SECRET = 'e2e-secret-com-pelo-menos-trinta-e-dois-caracteres';
const ISSUER = 'match-vagas-api';
const AUDIENCE = 'match-vagas-web';

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('Segurança (e2e)', () => {
  let app: TestApp;
  const jwt = new JwtService();

  beforeEach(async () => {
    app = await createTestApp();
    await resetDatabase(app);
  });

  afterEach(async () => {
    await app.close();
  });

  async function userIdOf(email: string): Promise<string> {
    const [row] = (await app
      .get(DataSource)
      .query('SELECT id FROM users WHERE email = $1', [email])) as {
      id: string;
    }[];
    return row!.id;
  }

  describe('tokens de acesso forjados', () => {
    it('rejeita token com algoritmo "none"', async () => {
      await registerUser(app);
      const sub = await userIdOf('ana@example.com');
      const forged = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({
        sub,
        role: 'admin',
        iss: ISSUER,
        aud: AUDIENCE,
        exp: Math.floor(Date.now() / 1000) + 600,
      })}.`;

      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${forged}`)
        .expect(401);
    });

    it('rejeita token assinado com outro segredo', async () => {
      await registerUser(app);
      const sub = await userIdOf('ana@example.com');
      const token = await jwt.signAsync(
        { sub, role: 'admin' },
        {
          secret: 'outro-segredo-qualquer-com-mais-de-32-chars',
          issuer: ISSUER,
          audience: AUDIENCE,
        },
      );
      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });

    it('rejeita token expirado ou de outra audiência', async () => {
      await registerUser(app);
      const sub = await userIdOf('ana@example.com');
      const expired = await jwt.signAsync(
        { sub, role: 'user', exp: Math.floor(Date.now() / 1000) - 10 },
        { secret: SECRET, issuer: ISSUER, audience: AUDIENCE },
      );
      const otherAudience = await jwt.signAsync(
        { sub, role: 'user' },
        {
          secret: SECRET,
          issuer: ISSUER,
          audience: 'outro-app',
          expiresIn: 600,
        },
      );

      for (const token of [expired, otherAudience]) {
        await request(app.getHttpServer())
          .get('/api/auth/me')
          .set('Authorization', `Bearer ${token}`)
          .expect(401);
      }
    });

    it('não confia no papel escrito no token: o papel vem do banco', async () => {
      await registerUser(app);
      const sub = await userIdOf('ana@example.com');
      const [row] = (await app
        .get(DataSource)
        .query('SELECT password_changed_at FROM users WHERE id = $1', [
          sub,
        ])) as {
        password_changed_at: Date;
      }[];
      const token = await jwt.signAsync(
        { sub, role: 'admin', pwv: row!.password_changed_at.getTime() },
        { secret: SECRET, issuer: ISSUER, audience: AUDIENCE, expiresIn: 600 },
      );

      await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/admin/ingestion/run')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);
    });

    it('invalida o token de acesso de uma conta excluída', async () => {
      const { accessToken } = await registerUser(app);
      const auth = { Authorization: `Bearer ${accessToken}` };
      await request(app.getHttpServer())
        .delete('/api/auth/me')
        .set(auth)
        .send({ password: 'senhaSegura123' })
        .expect(204);

      await request(app.getHttpServer())
        .get('/api/me/resume')
        .set(auth)
        .expect(401);
      await request(app.getHttpServer())
        .put('/api/me/resume')
        .set(auth)
        .send({ content: 'x'.repeat(60) })
        .expect(401);
    });
  });

  describe('refresh token', () => {
    it.each([
      'rv_refresh=nao-e-um-token',
      `rv_refresh=${'0'.repeat(36)}.${'a'.repeat(43)}`,
      "rv_refresh=' OR 1=1 --",
    ])('rejeita cookie adulterado: %s', async (cookie) => {
      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', cookie)
        .expect(401);
    });

    it('rejeita token com id válido e segredo trocado', async () => {
      const { cookie } = await registerUser(app);
      const [id] = cookie.replace('rv_refresh=', '').split('.');
      await request(app.getHttpServer())
        .post('/api/auth/refresh')
        .set('Cookie', `rv_refresh=${id}.${'b'.repeat(43)}`)
        .expect(401);
    });
  });

  describe('injeção', () => {
    const payloads = [
      "' OR '1'='1",
      "'; DROP TABLE jobs; --",
      "%' UNION SELECT password_hash FROM users --",
      '\\',
    ];

    it.each(payloads)('trata a busca "%s" como texto literal', async (q) => {
      await insertJobs(app, [{ title: 'Dev React' }]);
      const response = await request(app.getHttpServer())
        .get('/api/jobs')
        .query({ q })
        .expect(200);
      expect(response.body.total).toBe(0);

      const stillThere = await request(app.getHttpServer())
        .get('/api/jobs')
        .expect(200);
      expect(stillThere.body.total).toBe(1);
    });

    it.each(["admin@example.com' --", { $ne: null }, ['ana@example.com']])(
      'rejeita e-mail malicioso no login: %j',
      async (email) => {
        await registerUser(app);
        await request(app.getHttpServer())
          .post('/api/auth/login')
          .send({ email, password: 'senhaSegura123' })
          .expect(400);
      },
    );

    it('rejeita poluição de protótipo no corpo', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/register')
        .set('Content-Type', 'application/json')
        .send(
          '{"email":"ana@example.com","name":"Ana","password":"senhaSegura123","__proto__":{"role":"admin"}}',
        );
      expect([400, 202]).toContain(response.status);
      expect(({} as Record<string, unknown>).role).toBeUndefined();

      if (response.status === 202) {
        const [row] = (await app
          .get(DataSource)
          .query('SELECT role FROM users WHERE email = $1', [
            'ana@example.com',
          ])) as {
          role: string;
        }[];
        expect(row?.role).toBe('user');
      }
    });

    it('rejeita parâmetros duplicados ou com tipo errado', async () => {
      const server = app.getHttpServer();
      await request(server).get('/api/jobs?q=a&q=b').expect(400);
      await request(server).get('/api/jobs?page=1&page=2').expect(400);
      await request(server).get('/api/jobs?remote=talvez').expect(400);
      await request(server).get('/api/jobs?seniority=ceo').expect(400);
    });
  });

  describe('XSS e conteúdo armazenado', () => {
    it('devolve o currículo como texto, sem interpretar HTML', async () => {
      const { accessToken } = await registerUser(app);
      const payload = `<script>alert(1)</script><img src=x onerror=alert(1)> ${'React '.repeat(10)}`;
      const response = await request(app.getHttpServer())
        .put('/api/me/resume')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ content: payload })
        .expect(200);

      expect(response.headers['content-type']).toMatch(/application\/json/);
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.body.content).toBe(payload.trim());
    });

    it('aceita caracteres nulos sem erro 500', async () => {
      const { accessToken } = await registerUser(app);
      await request(app.getHttpServer())
        .put('/api/me/resume')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ content: `React\u0000 ${'TypeScript '.repeat(10)}` })
        .expect(200);
    });
  });

  describe('controle de acesso (IDOR)', () => {
    it('uma pessoa nunca vê nem altera o currículo de outra', async () => {
      const ana = await registerUser(app, 'ana@example.com');
      const bia = await registerUser(app, 'bia@example.com');
      const server = app.getHttpServer();

      await request(server)
        .put('/api/me/resume')
        .set('Authorization', `Bearer ${ana.accessToken}`)
        .send({ content: `Currículo da Ana ${'React '.repeat(10)}` })
        .expect(200);

      await request(server)
        .get('/api/me/resume')
        .set('Authorization', `Bearer ${bia.accessToken}`)
        .expect(404);
      await request(server)
        .delete('/api/me/resume')
        .set('Authorization', `Bearer ${bia.accessToken}`)
        .expect(204);

      const anaResume = await request(server)
        .get('/api/me/resume')
        .set('Authorization', `Bearer ${ana.accessToken}`)
        .expect(200);
      expect(anaResume.body.content).toContain('Currículo da Ana');
    });

    it('ignora userId enviado no corpo', async () => {
      const ana = await registerUser(app, 'ana@example.com');
      const bia = await registerUser(app, 'bia@example.com');
      const anaId = await userIdOf('ana@example.com');

      await request(app.getHttpServer())
        .put('/api/me/resume')
        .set('Authorization', `Bearer ${bia.accessToken}`)
        .send({ userId: anaId, content: 'x'.repeat(60) })
        .expect(400);

      await request(app.getHttpServer())
        .get('/api/me/resume')
        .set('Authorization', `Bearer ${ana.accessToken}`)
        .expect(404);
    });
  });

  describe('força bruta', () => {
    it('bloqueia a conta após muitas tentativas, mesmo vindas de IPs diferentes', async () => {
      await registerUser(app);
      const server = app.getHttpServer();

      for (let i = 0; i < 10; i++) {
        await request(server)
          .post('/api/auth/login')
          .set('X-Forwarded-For', `10.0.0.${i}`)
          .send({ email: 'ana@example.com', password: `tentativa${i}errada` })
          .expect(401);
      }

      const final = await request(server)
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.0.1.1')
        .send({ email: 'ANA@example.com', password: 'senhaSegura123' })
        .expect(429);
      expect(final.headers['retry-after']).toBeDefined();
    });
  });

  describe('CORS, cabeçalhos e respostas', () => {
    it('não libera CORS para origens desconhecidas', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/jobs')
        .set('Origin', 'https://site-malicioso.com');
      expect(response.headers['access-control-allow-origin']).toBeUndefined();

      const allowed = await request(app.getHttpServer())
        .get('/api/jobs')
        .set('Origin', 'http://localhost:5173');
      expect(allowed.headers['access-control-allow-origin']).toBe(
        'http://localhost:5173',
      );
    });

    it('envia cabeçalhos de segurança e não revela a tecnologia', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .expect(200);
      expect(response.headers['x-powered-by']).toBeUndefined();
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['content-security-policy']).toBeDefined();
    });

    it('impede cache de respostas com tokens', async () => {
      await registerUser(app);
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: 'ana@example.com', password: 'senhaSegura123' })
        .expect(200);
      expect(response.headers['cache-control']).toMatch(/no-store/);
    });

    it('nunca devolve hash de senha ou dados internos', async () => {
      const { accessToken } = await registerUser(app);
      const me = await request(app.getHttpServer())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      expect(JSON.stringify(me.body)).not.toMatch(/argon2|password/i);
    });

    it('responde 400 para JSON malformado, sem stack trace', async () => {
      const response = await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"email": "ana@example.com",')
        .expect(400);
      expect(JSON.stringify(response.body)).not.toMatch(
        /at \w+ \(|node_modules|SyntaxError/,
      );
    });

    it('responde 413 para corpos grandes demais', async () => {
      await request(app.getHttpServer())
        .post('/api/auth/login')
        .set('Content-Type', 'application/json')
        .send(
          JSON.stringify({ email: 'a@a.com', password: 'x'.repeat(200_000) }),
        )
        .expect(413);
    });

    it('não expõe a rota de documentação fora do desenvolvimento', async () => {
      await request(app.getHttpServer()).get('/api/docs').expect(404);
    });

    it('não aceita X-Request-Id malicioso', async () => {
      const response = await request(app.getHttpServer())
        .get('/api/health')
        .set('X-Request-Id', 'abc\r\nSet-Cookie: x=1'.replace(/\r\n/g, ' '));
      expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    });
  });
});
