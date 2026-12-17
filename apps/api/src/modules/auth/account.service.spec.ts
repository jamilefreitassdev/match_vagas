import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { MailService } from '../mail/mail.service.js';
import { type User, UserRole } from '../users/user.entity.js';
import type { UsersService } from '../users/users.service.js';
import { AccountService } from './account.service.js';
import type { AuthService } from './auth.service.js';
import type { EmailTokenService } from './email-tokens/email-token.service.js';
import type { LoginAttemptsService } from './login-attempts/login-attempts.service.js';
import { PasswordService } from './password.service.js';
import type { TwoFactorService } from './two-factor/two-factor.service.js';

type Mocked = Record<string, ReturnType<typeof vi.fn>>;

function mockOf(methods: string[]): Mocked {
  return Object.fromEntries(methods.map((name) => [name, vi.fn()]));
}

describe('AccountService', () => {
  const passwords = new PasswordService();
  let user: User;
  let users: Mocked;
  let mail: Mocked;
  let emailTokens: Mocked;
  let auth: Mocked;
  let attempts: Mocked;
  let service: AccountService;

  beforeEach(async () => {
    user = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'ana@example.com',
      name: 'Ana',
      passwordHash: await passwords.hash('senhaSegura123'),
      role: UserRole.User,
      emailVerifiedAt: new Date(),
      passwordChangedAt: new Date(),
      totpSecret: null,
      totpPendingSecret: null,
      totpEnabledAt: null,
      totpLastStep: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    users = mockOf([
      'findByEmail',
      'findById',
      'create',
      'markEmailVerified',
      'updatePassword',
      'remove',
    ]);
    users.findById.mockResolvedValue(user);
    mail = mockOf([
      'sendEmailVerification',
      'sendAccountAlreadyExists',
      'sendPasswordReset',
      'sendPasswordChanged',
      'sendTwoFactorChanged',
    ]);
    emailTokens = mockOf(['issue', 'consume']);
    emailTokens.issue.mockResolvedValue('token');
    auth = mockOf(['revokeAllSessions', 'startSession']);
    attempts = mockOf(['reset']);
    service = new AccountService(
      users as unknown as UsersService,
      passwords,
      emailTokens as unknown as EmailTokenService,
      mail as unknown as MailService,
      auth as unknown as AuthService,
      attempts as unknown as LoginAttemptsService,
      mockOf([
        'startSetup',
        'enable',
        'disable',
        'verify',
      ]) as unknown as TwoFactorService,
    );
  });

  const dto = {
    email: 'ana@example.com',
    name: 'Ana',
    password: 'outraSenha123',
  };

  it('cria a conta sem sessão e envia o link de confirmação', async () => {
    users.findByEmail.mockResolvedValue(null);
    users.create.mockResolvedValue(
      Object.assign({}, user, { emailVerifiedAt: null }),
    );

    await expect(service.register(dto)).resolves.toBeUndefined();

    expect(emailTokens.issue).toHaveBeenCalledWith(user.id, 'verify_email');
    expect(mail.sendEmailVerification).toHaveBeenCalledWith(
      user.email,
      'Ana',
      'token',
    );
    expect(auth.startSession).not.toHaveBeenCalled();
  });

  it('responde igual quando o e-mail já existe e avisa o dono por e-mail', async () => {
    users.findByEmail.mockResolvedValue(user);

    await expect(service.register(dto)).resolves.toBeUndefined();

    expect(users.create).not.toHaveBeenCalled();
    expect(mail.sendAccountAlreadyExists).toHaveBeenCalledWith(
      user.email,
      user.name,
    );
    expect(users.updatePassword).not.toHaveBeenCalled();
  });

  it('ignora cadastro simultâneo com o mesmo e-mail sem revelar nada', async () => {
    users.findByEmail.mockResolvedValue(null);
    users.create.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error('duplicate'), { code: '23505' }),
      ),
    );
    await expect(service.register(dto)).resolves.toBeUndefined();
  });

  it('não revela se o e-mail existe ao pedir redefinição de senha', async () => {
    users.findByEmail.mockResolvedValue(null);
    await expect(
      service.requestPasswordReset('nao@existe.com'),
    ).resolves.toBeUndefined();
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('ao redefinir a senha, encerra todas as sessões e desbloqueia a conta', async () => {
    emailTokens.consume.mockResolvedValue(user.id);

    await service.resetPassword({ token: 'token', password: 'novaSenha1234' });

    const [, hash] = users.updatePassword.mock.calls[0] as [string, string];
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(auth.revokeAllSessions).toHaveBeenCalledWith(user.id);
    expect(attempts.reset).toHaveBeenCalledWith(user.email);
    expect(mail.sendPasswordChanged).toHaveBeenCalled();
  });

  it('exige a senha atual para trocar a senha', async () => {
    await expect(
      service.changePassword(user.id, {
        currentPassword: 'errada123456',
        newPassword: 'novaSenha1234',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      service.changePassword(user.id, {
        currentPassword: 'senhaSegura123',
        newPassword: 'senhaSegura123',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(users.updatePassword).not.toHaveBeenCalled();
  });

  it('exige a senha para excluir a conta', async () => {
    await expect(
      service.deleteAccount(user.id, 'errada123456'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(users.remove).not.toHaveBeenCalled();
  });
});
