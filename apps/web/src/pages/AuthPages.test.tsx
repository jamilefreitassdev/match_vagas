import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setSession } from '../api/client';
import { mockApi, renderRoutes } from '../test/render';
import { ForgotPasswordPage, LoginPage, RegisterPage, ResetPasswordPage, VerifyEmailPage } from './AuthPages';

const TOKEN = '11111111-1111-4111-8111-111111111111.abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';
const user = {
  id: 'u1',
  email: 'ana@example.com',
  name: 'Ana',
  role: 'user',
  emailVerified: true,
  twoFactorEnabled: false,
  createdAt: '2026-12-01T00:00:00.000Z',
};
const ACCEPTED = {
  status: 202,
  body: { message: 'Se o e-mail puder ser usado, você receberá as instruções.' },
};

describe('páginas de autenticação', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setSession(null);
  });

  it('cadastro pede confirmação por e-mail e não abre sessão', async () => {
    const calls = mockApi({ 'POST /api/auth/register': () => ACCEPTED });
    renderRoutes('/cadastro', { '/cadastro': <RegisterPage /> });

    await userEvent.type(screen.getByLabelText('Nome'), 'Ana');
    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(/^Senha/), 'senha-forte-123');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(await screen.findByText('Confira seu e-mail')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/cadastro');
    expect(calls.filter((call) => call.path === '/api/auth/register')).toHaveLength(1);
  });

  it('login com e-mail não confirmado oferece reenvio do link', async () => {
    const calls = mockApi({
      'POST /api/auth/login': () => ({
        status: 403,
        body: {
          statusCode: 403,
          message: 'Confirme seu e-mail antes de entrar.',
          code: 'EMAIL_NOT_VERIFIED',
        },
      }),
      'POST /api/auth/resend-verification': () => ACCEPTED,
    });
    renderRoutes('/entrar', { '/entrar': <LoginPage /> });

    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-forte-123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Reenviar e-mail de confirmação' }));

    expect(await screen.findByText(ACCEPTED.body.message)).toBeInTheDocument();
    expect(calls.find((call) => call.path === '/api/auth/resend-verification')?.body).toEqual({
      email: 'ana@example.com',
    });
  });

  it('login com 2FA pede o código e só então abre a sessão', async () => {
    const calls = mockApi({
      'POST /api/auth/login': () => ({
        status: 200,
        body: { twoFactorRequired: true, challengeToken: 'desafio' },
      }),
      'POST /api/auth/2fa/login': () => ({ status: 200, body: { user, accessToken: 'token' } }),
    });
    renderRoutes('/entrar', { '/entrar': <LoginPage />, '/compatibilidade': <p>Início</p> });

    await userEvent.type(screen.getByLabelText('E-mail'), 'ana@example.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-forte-123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Verificação em duas etapas')).toBeInTheDocument();
    expect(screen.queryByText('Início')).toBeNull();

    await userEvent.type(screen.getByLabelText('Código'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Verificar' }));

    expect(await screen.findByText('Início')).toBeInTheDocument();
    expect(calls.find((call) => call.path === '/api/auth/2fa/login')?.body).toEqual({
      challengeToken: 'desafio',
      code: '123456',
    });
  });

  it('confirmação de e-mail envia o token uma vez e o remove da URL', async () => {
    const calls = mockApi({ 'POST /api/auth/verify-email': () => ({ status: 204 }) });
    renderRoutes(`/confirmar-email?token=${TOKEN}`, { '/confirmar-email': <VerifyEmailPage /> });

    expect(await screen.findByText('E-mail confirmado. Agora você já pode entrar.')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/confirmar-email$/);
    const verifyCalls = calls.filter((call) => call.path === '/api/auth/verify-email');
    expect(verifyCalls).toHaveLength(1);
    expect(verifyCalls[0]?.body).toEqual({ token: TOKEN });
  });

  it('confirmação de e-mail recusa token malformado sem chamar a API', async () => {
    const calls = mockApi({});
    renderRoutes('/confirmar-email?token=%3Cscript%3E', { '/confirmar-email': <VerifyEmailPage /> });

    expect(await screen.findByText(/Link inválido/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/confirmar-email$/));
    expect(calls.some((call) => call.path === '/api/auth/verify-email')).toBe(false);
  });

  it('esqueci a senha mostra a mesma resposta para qualquer e-mail', async () => {
    mockApi({ 'POST /api/auth/forgot-password': () => ACCEPTED });
    renderRoutes('/esqueci-senha', { '/esqueci-senha': <ForgotPasswordPage /> });

    await userEvent.type(screen.getByLabelText('E-mail'), 'qualquer@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar link de redefinição' }));

    expect(await screen.findByText(ACCEPTED.body.message)).toBeInTheDocument();
  });

  it('redefinição de senha envia token e nova senha', async () => {
    const calls = mockApi({ 'POST /api/auth/reset-password': () => ({ status: 204 }) });
    renderRoutes(`/redefinir-senha?token=${TOKEN}`, { '/redefinir-senha': <ResetPasswordPage /> });

    await userEvent.type(screen.getByLabelText(/^Nova senha/), 'outra-senha-456');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar nova senha' }));

    expect(await screen.findByText(/Senha alterada/)).toBeInTheDocument();
    expect(calls.find((call) => call.path === '/api/auth/reset-password')?.body).toEqual({
      token: TOKEN,
      password: 'outra-senha-456',
    });
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/redefinir-senha$/);
  });
});
