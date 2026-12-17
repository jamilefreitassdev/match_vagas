import { Secret, TOTP } from 'otpauth';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
  createTestApp,
  login,
  mailbox,
  registerUnverified,
  registerUser,
  resetDatabase,
  sessionFrom,
  type TestApp,
  tokenFromMail,
  VALID_PASSWORD,
  waitForMail,
} from './helpers.js';

const NEW_PASSWORD = 'novaSenhaForte456';

describe('Conta: e-mail, senha e 2FA (e2e)', () => {
  let app: TestApp;

  beforeEach(async () => {
    app = await createTestApp();
    await resetDatabase(app);
  });

  afterEach(async () => {
    await app.close();
  });

  const server = () => app.getHttpServer();

  describe('confirmação de e-mail', () => {
    it('não aceita link de redefinição de senha como confirmação', async () => {
      await registerUser(app);
      await request(server())
        .post('/api/auth/forgot-password')
        .send({ email: 'ana@example.com' });
      const resetToken = tokenFromMail(
        await waitForMail(app, 'ana@example.com', /Redefinição/),
      );

      await request(server())
        .post('/api/auth/verify-email')
        .send({ token: resetToken })
        .expect(400);
    });

    it('invalida o link anterior quando um novo é pedido', async () => {
      const first = await registerUnverified(app);
      await request(server())
        .post('/api/auth/resend-verification')
        .send({ email: 'ana@example.com' })
        .expect(202);
      await waitForMail(app, 'ana@example.com', /Confirme/);
      const second = tokenFromMail(mailbox(app).lastTo('ana@example.com')!);
      expect(second).not.toBe(first);

      await request(server())
        .post('/api/auth/verify-email')
        .send({ token: first })
        .expect(400);
      await request(server())
        .post('/api/auth/verify-email')
        .send({ token: second })
        .expect(204);
    });

    it('responde igual ao reenviar para e-mail inexistente', async () => {
      const response = await request(server())
        .post('/api/auth/resend-verification')
        .send({ email: 'ninguem@example.com' })
        .expect(202);
      expect(response.body.message).toMatch(/Se o e-mail puder ser usado/);
      expect(mailbox(app).sent).toHaveLength(0);
    });

    it('recusa link expirado', async () => {
      const token = await registerUnverified(app);
      await app
        .get(DataSource)
        .query(
          `UPDATE email_tokens SET expires_at = now() - interval '1 minute'`,
        );
      await request(server())
        .post('/api/auth/verify-email')
        .send({ token })
        .expect(400);
    });
  });

  describe('recuperação de senha', () => {
    it('não revela se o e-mail existe', async () => {
      const response = await request(server())
        .post('/api/auth/forgot-password')
        .send({ email: 'ninguem@example.com' })
        .expect(202);
      expect(response.body.message).toMatch(/Se o e-mail puder ser usado/);
      expect(mailbox(app).sent).toHaveLength(0);
    });

    it('troca a senha uma única vez e derruba todas as sessões antigas', async () => {
      const old = await registerUser(app);
      await request(server())
        .post('/api/auth/forgot-password')
        .send({ email: 'ana@example.com' });
      const token = tokenFromMail(
        await waitForMail(app, 'ana@example.com', /Redefinição/),
      );

      await request(server())
        .post('/api/auth/reset-password')
        .send({ token, password: 'curta' })
        .expect(400);
      await request(server())
        .post('/api/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);
      await request(server())
        .post('/api/auth/reset-password')
        .send({ token, password: 'outraSenha789' })
        .expect(400);

      await new Promise((resolve) => setTimeout(resolve, 1100));
      await request(server())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${old.accessToken}`)
        .expect(401);
      await request(server())
        .post('/api/auth/refresh')
        .set('Cookie', old.cookie)
        .expect(401);
      await request(server())
        .post('/api/auth/login')
        .send({ email: 'ana@example.com', password: VALID_PASSWORD })
        .expect(401);
      await login(app, 'ana@example.com', NEW_PASSWORD);
      await waitForMail(app, 'ana@example.com', /senha .* foi alterada/);
    });

    it('desbloqueia a conta depois da redefinição', async () => {
      await registerUser(app);
      for (let i = 0; i < 10; i++) {
        await request(server())
          .post('/api/auth/login')
          .set('X-Forwarded-For', `10.1.0.${i}`)
          .send({ email: 'ana@example.com', password: `errada${i}xx` })
          .expect(401);
      }
      await request(server())
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.1.1.1')
        .send({ email: 'ana@example.com', password: VALID_PASSWORD })
        .expect(429);

      await request(server())
        .post('/api/auth/forgot-password')
        .send({ email: 'ana@example.com' });
      const token = tokenFromMail(
        await waitForMail(app, 'ana@example.com', /Redefinição/),
      );
      await request(server())
        .post('/api/auth/reset-password')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);

      await request(server())
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.1.1.2')
        .send({ email: 'ana@example.com', password: NEW_PASSWORD })
        .expect(200);
    });

    it('limita a quantidade de e-mails para o mesmo endereço (anti-spam)', async () => {
      await registerUser(app);
      mailbox(app).sent.length = 0;
      for (let i = 0; i < 8; i++) {
        await request(server())
          .post('/api/auth/forgot-password')
          .set('X-Forwarded-For', `10.2.0.${i}`)
          .send({ email: 'ana@example.com' })
          .expect(202);
      }
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(mailbox(app).sent.length).toBeLessThanOrEqual(4);
    });
  });

  describe('troca de senha logada', () => {
    it('exige a senha atual, emite nova sessão e invalida as antigas', async () => {
      const old = await registerUser(app);
      const auth = { Authorization: `Bearer ${old.accessToken}` };

      await request(server())
        .post('/api/auth/change-password')
        .set(auth)
        .send({ currentPassword: 'erradaSenha1', newPassword: NEW_PASSWORD })
        .expect(401);

      await new Promise((resolve) => setTimeout(resolve, 1100));
      const response = await request(server())
        .post('/api/auth/change-password')
        .set(auth)
        .send({ currentPassword: VALID_PASSWORD, newPassword: NEW_PASSWORD })
        .expect(200);
      const fresh = sessionFrom(response);

      await request(server()).get('/api/auth/me').set(auth).expect(401);
      await request(server())
        .post('/api/auth/refresh')
        .set('Cookie', old.cookie)
        .expect(401);
      await request(server())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${fresh.accessToken}`)
        .expect(200);
    });
  });

  describe('dispositivo confiável', () => {
    it('deixa o dono entrar durante um ataque de força bruta à conta', async () => {
      const { deviceCookie } = await registerUser(app);

      for (let i = 0; i < 10; i++) {
        await request(server())
          .post('/api/auth/login')
          .set('X-Forwarded-For', `10.3.0.${i}`)
          .send({ email: 'ana@example.com', password: `errada${i}xx` })
          .expect(401);
      }

      await request(server())
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.3.1.1')
        .send({ email: 'ana@example.com', password: VALID_PASSWORD })
        .expect(429);
      await request(server())
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.3.1.3')
        .set('Cookie', `rv_device=${'A'.repeat(22)}.${'B'.repeat(43)}`)
        .send({ email: 'ana@example.com', password: VALID_PASSWORD })
        .expect(429);
      await request(server())
        .post('/api/auth/login')
        .set('X-Forwarded-For', '10.3.1.2')
        .set('Cookie', deviceCookie)
        .send({ email: 'ana@example.com', password: VALID_PASSWORD })
        .expect(200);
    });
  });

  describe('verificação em duas etapas (TOTP)', () => {
    function totpFor(secret: string): TOTP {
      return new TOTP({
        secret: Secret.fromBase32(secret),
        digits: 6,
        period: 30,
      });
    }

    async function enableTwoFactor(accessToken: string) {
      const auth = { Authorization: `Bearer ${accessToken}` };
      await request(server())
        .post('/api/auth/2fa/setup')
        .set(auth)
        .send({ password: 'erradaSenha1' })
        .expect(401);
      const setup = await request(server())
        .post('/api/auth/2fa/setup')
        .set(auth)
        .send({ password: VALID_PASSWORD })
        .expect(200);
      expect(setup.body.otpauthUrl).toMatch(/^otpauth:\/\/totp\/MatchVagas/);

      const totp = totpFor(setup.body.secret as string);
      await request(server())
        .post('/api/auth/2fa/enable')
        .set(auth)
        .send({ code: '000000' })
        .expect(400);
      const enabled = await request(server())
        .post('/api/auth/2fa/enable')
        .set(auth)
        .send({ code: totp.generate() })
        .expect(200);
      expect(enabled.body.recoveryCodes).toHaveLength(10);
      return { totp, recoveryCodes: enabled.body.recoveryCodes as string[] };
    }

    it('guarda o segredo criptografado no banco', async () => {
      const { accessToken } = await registerUser(app);
      await enableTwoFactor(accessToken);
      const [row] = (await app
        .get(DataSource)
        .query('SELECT totp_secret FROM users WHERE email = $1', [
          'ana@example.com',
        ])) as {
        totp_secret: string;
      }[];
      expect(row!.totp_secret).toMatch(/^v1\./);
      expect(row!.totp_secret).not.toMatch(/^[A-Z2-7]{32}$/);
    });

    it('exige o segundo fator no login e bloqueia reuso do mesmo código', async () => {
      const { accessToken } = await registerUser(app);
      const { totp } = await enableTwoFactor(accessToken);

      const first = await request(server())
        .post('/api/auth/login')
        .send({ email: 'ana@example.com', password: VALID_PASSWORD })
        .expect(200);
      expect(first.body).toEqual({
        twoFactorRequired: true,
        challengeToken: expect.any(String),
      });
      expect(first.headers['set-cookie']).toBeUndefined();

      await request(server())
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${first.body.challengeToken}`)
        .expect(401);

      const nextCode = totp.generate({ timestamp: Date.now() + 30_000 });
      await request(server())
        .post('/api/auth/2fa/login')
        .send({ challengeToken: first.body.challengeToken, code: '123456' })
        .expect(401);
      const session = await request(server())
        .post('/api/auth/2fa/login')
        .send({ challengeToken: first.body.challengeToken, code: nextCode })
        .expect(200);
      expect(session.body.user.twoFactorEnabled).toBe(true);

      await request(server())
        .post('/api/auth/2fa/login')
        .send({ challengeToken: first.body.challengeToken, code: nextCode })
        .expect(401);
    });

    it('aceita cada código de recuperação uma única vez', async () => {
      const { accessToken } = await registerUser(app);
      const { recoveryCodes } = await enableTwoFactor(accessToken);
      const challenge = async () =>
        (
          await request(server())
            .post('/api/auth/login')
            .send({ email: 'ana@example.com', password: VALID_PASSWORD })
            .expect(200)
        ).body.challengeToken as string;

      await request(server())
        .post('/api/auth/2fa/login')
        .send({
          challengeToken: await challenge(),
          code: recoveryCodes[0]!.toLowerCase(),
        })
        .expect(200);
      await request(server())
        .post('/api/auth/2fa/login')
        .send({ challengeToken: await challenge(), code: recoveryCodes[0] })
        .expect(401);
    });

    it('exige senha e código para desativar', async () => {
      const { accessToken } = await registerUser(app);
      const { totp } = await enableTwoFactor(accessToken);
      const auth = { Authorization: `Bearer ${accessToken}` };
      const code = totp.generate({ timestamp: Date.now() + 30_000 });

      await request(server())
        .post('/api/auth/2fa/disable')
        .set(auth)
        .send({ password: 'erradaSenha1', code })
        .expect(401);
      await request(server())
        .post('/api/auth/2fa/disable')
        .set(auth)
        .send({ password: VALID_PASSWORD, code: '000000' })
        .expect(401);
      await request(server())
        .post('/api/auth/2fa/disable')
        .set(auth)
        .send({ password: VALID_PASSWORD, code })
        .expect(204);

      const me = await request(server())
        .get('/api/auth/me')
        .set(auth)
        .expect(200);
      expect(me.body.twoFactorEnabled).toBe(false);
      await waitForMail(app, 'ana@example.com', /desativada/);
    });
  });
});
