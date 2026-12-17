import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setSession } from '../api/client';
import { mockApi, renderRoutes } from '../test/render';
import { SecurityPage } from './SecurityPage';

function me(twoFactorEnabled: boolean) {
  return {
    id: 'u1',
    email: 'ana@example.com',
    name: 'Ana',
    role: 'user',
    emailVerified: true,
    twoFactorEnabled,
    createdAt: '2026-12-01T00:00:00.000Z',
  };
}

describe('SecurityPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setSession(null);
  });

  it('ativa o 2FA mostrando QR code local e códigos de recuperação', async () => {
    let enabled = false;
    const calls = mockApi({
      'GET /api/auth/me': () => ({ status: 200, body: me(enabled) }),
      'POST /api/auth/2fa/setup': () => ({
        status: 200,
        body: {
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUrl: 'otpauth://totp/MatchVagas:ana?secret=JBSWY3DPEHPK3PXP',
        },
      }),
      'POST /api/auth/2fa/enable': () => {
        enabled = true;
        return { status: 200, body: { recoveryCodes: ['AAAAA-BBBBB', 'CCCCC-DDDDD'] } };
      },
    });
    renderRoutes('/seguranca', { '/seguranca': <SecurityPage /> });

    await userEvent.type(
      await screen.findByLabelText('Confirme sua senha', { selector: 'input[name="password"]' }),
      'senha-forte-123',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Ativar verificação em duas etapas' }));

    const qr = await screen.findByAltText('QR code para o aplicativo autenticador');
    expect(qr.getAttribute('src')).toMatch(/^data:image\/png;base64,/);
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Código de 6 dígitos'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar e ativar' }));

    expect(await screen.findByText('AAAAA-BBBBB')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Já guardei os códigos' }));
    expect(await screen.findByText('A verificação em duas etapas está ativa.')).toBeInTheDocument();
    expect(calls.every((call) => !call.path.startsWith('http'))).toBe(true);
  });

  it('desativa o 2FA exigindo senha e código', async () => {
    let enabled = true;
    const calls = mockApi({
      'GET /api/auth/me': () => ({ status: 200, body: me(enabled) }),
      'POST /api/auth/2fa/disable': () => {
        enabled = false;
        return { status: 204 };
      },
    });
    renderRoutes('/seguranca', { '/seguranca': <SecurityPage /> });

    await screen.findByText('A verificação em duas etapas está ativa.');
    const passwordInputs = screen.getAllByLabelText('Senha');
    await userEvent.type(passwordInputs[0]!, 'senha-forte-123');
    await userEvent.type(screen.getByLabelText('Código do aplicativo ou de recuperação'), 'AAAAA-BBBBB');
    await userEvent.click(screen.getByRole('button', { name: 'Desativar' }));

    expect(
      await screen.findByRole('button', { name: 'Ativar verificação em duas etapas' }),
    ).toBeInTheDocument();
    expect(calls.find((call) => call.path === '/api/auth/2fa/disable')?.body).toEqual({
      password: 'senha-forte-123',
      code: 'AAAAA-BBBBB',
    });
  });

  it('troca de senha atualiza a sessão com o novo token', async () => {
    const calls = mockApi({
      'GET /api/auth/me': () => ({ status: 200, body: me(false) }),
      'POST /api/auth/change-password': () => ({
        status: 200,
        body: { user: me(false), accessToken: 'novo' },
      }),
    });
    renderRoutes('/seguranca', { '/seguranca': <SecurityPage /> });

    await userEvent.type(screen.getByLabelText('Senha atual'), 'senha-forte-123');
    await userEvent.type(screen.getByLabelText(/^Nova senha/), 'outra-senha-456');
    await userEvent.click(screen.getByRole('button', { name: 'Alterar senha' }));

    expect(await screen.findByText('Senha alterada.')).toBeInTheDocument();
    expect(calls.find((call) => call.path === '/api/auth/change-password')?.body).toEqual({
      currentPassword: 'senha-forte-123',
      newPassword: 'outra-senha-456',
    });
  });
});
