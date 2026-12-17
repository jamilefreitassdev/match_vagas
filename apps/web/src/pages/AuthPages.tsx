import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { api } from '../api/endpoints';
import { useAuth } from '../auth/useAuth';
import { ErrorMessage } from '../components/ErrorMessage';
import { safeRedirectPath } from '../lib/format';
import { useTokenFromUrl } from '../lib/useTokenFromUrl';

const PASSWORD_HINT = 'Mínimo de 10 caracteres, com letras e números.';

function useRedirectAfterAuth() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: unknown } | null)?.from;
  return () => navigate(safeRedirectPath(from), { replace: true });
}

function isUnverifiedEmail(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'EMAIL_NOT_VERIFIED';
}

function NewPasswordInput({ name, label }: { name: string; label: string }) {
  return (
    <label>
      {label}
      <input
        name={name}
        type="password"
        autoComplete="new-password"
        required
        minLength={10}
        maxLength={128}
        aria-describedby={`${name}-hint`}
      />
      <small id={`${name}-hint`} className="muted">
        {PASSWORD_HINT}
      </small>
    </label>
  );
}

function ResendVerification({ email }: { email: string }) {
  const resend = useMutation({ mutationFn: () => api.resendVerification(email) });

  if (resend.isSuccess) return <p className="success">{resend.data.message}</p>;
  return (
    <>
      <button type="button" className="link" onClick={() => resend.mutate()} disabled={resend.isPending}>
        Reenviar e-mail de confirmação
      </button>
      <ErrorMessage error={resend.error} />
    </>
  );
}

function TwoFactorStep({ challengeToken, onDone }: { challengeToken: string; onDone: () => void }) {
  const { completeTwoFactor } = useAuth();
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code')).trim();
    setSubmitting(true);
    setError(null);
    try {
      await completeTwoFactor(challengeToken, code);
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <p>Digite o código de 6 dígitos do seu aplicativo autenticador ou um código de recuperação.</p>
      <label>
        Código
        <input
          name="code"
          autoComplete="one-time-code"
          inputMode="text"
          required
          minLength={6}
          maxLength={20}
          autoFocus
        />
      </label>
      <ErrorMessage error={error} />
      <button type="submit" disabled={submitting}>
        {submitting ? 'Verificando…' : 'Verificar'}
      </button>
    </form>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const redirect = useRedirectAfterAuth();
  const [error, setError] = useState<unknown>(null);
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [challengeToken, setChallengeToken] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setError(null);
    try {
      const outcome = await login(email, String(form.get('password')));
      if (outcome.status === 'two-factor') setChallengeToken(outcome.challengeToken);
      else redirect();
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (challengeToken) {
    return (
      <section className="auth card">
        <h1>Verificação em duas etapas</h1>
        <TwoFactorStep challengeToken={challengeToken} onDone={redirect} />
        <p className="muted">
          <button type="button" className="link" onClick={() => setChallengeToken(null)}>
            Voltar
          </button>
        </p>
      </section>
    );
  }

  return (
    <section className="auth card">
      <h1>Entrar</h1>
      <form onSubmit={handleSubmit}>
        <label>
          E-mail
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label>
          Senha
          <input name="password" type="password" autoComplete="current-password" required maxLength={128} />
        </label>
        <ErrorMessage error={error} />
        {isUnverifiedEmail(error) && <ResendVerification email={email} />}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
      <p className="muted">
        <Link to="/esqueci-senha">Esqueci minha senha</Link>
      </p>
      <p className="muted">
        Ainda não tem conta? <Link to="/cadastro">Cadastre-se</Link>
      </p>
    </section>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const [error, setError] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setError(null);
    try {
      setSentMessage(
        await register(String(form.get('name')), String(form.get('email')), String(form.get('password'))),
      );
    } catch (err) {
      setError(err);
    } finally {
      setSubmitting(false);
    }
  };

  if (sentMessage) {
    return (
      <section className="auth card">
        <h1>Confira seu e-mail</h1>
        <p role="status">{sentMessage}</p>
        <p className="muted">
          Abra o link enviado para confirmar o endereço. Depois disso você já pode entrar.
        </p>
        <p>
          <Link to="/entrar">Ir para o login</Link>
        </p>
      </section>
    );
  }

  return (
    <section className="auth card">
      <h1>Criar conta</h1>
      <form onSubmit={handleSubmit}>
        <label>
          Nome
          <input name="name" autoComplete="name" required minLength={2} maxLength={100} />
        </label>
        <label>
          E-mail
          <input name="email" type="email" autoComplete="email" required maxLength={254} />
        </label>
        <NewPasswordInput name="password" label="Senha" />
        <ErrorMessage error={error} />
        <button type="submit" disabled={submitting}>
          {submitting ? 'Criando…' : 'Criar conta'}
        </button>
      </form>
      <p className="muted">
        Já tem conta? <Link to="/entrar">Entrar</Link>
      </p>
    </section>
  );
}

export function VerifyEmailPage() {
  const token = useTokenFromUrl();
  const verify = useMutation({ mutationFn: (value: string) => api.verifyEmail(value) });
  const started = useRef(false);
  const { mutate } = verify;

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    mutate(token);
  }, [token, mutate]);

  return (
    <section className="auth card">
      <h1>Confirmação de e-mail</h1>
      {!token && <p className="alert">Link inválido. Abra novamente o link recebido por e-mail.</p>}
      {verify.isPending && <p className="muted">Confirmando…</p>}
      {verify.isSuccess && (
        <>
          <p className="success" role="status">
            E-mail confirmado. Agora você já pode entrar.
          </p>
          <Link to="/entrar">Entrar</Link>
        </>
      )}
      <ErrorMessage error={verify.error} />
    </section>
  );
}

export function ForgotPasswordPage() {
  const request = useMutation({ mutationFn: (email: string) => api.forgotPassword(email) });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    request.mutate(String(new FormData(event.currentTarget).get('email')));
  };

  return (
    <section className="auth card">
      <h1>Recuperar senha</h1>
      {request.isSuccess ? (
        <p role="status">{request.data.message}</p>
      ) : (
        <form onSubmit={handleSubmit}>
          <label>
            E-mail
            <input name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <ErrorMessage error={request.error} />
          <button type="submit" disabled={request.isPending}>
            Enviar link de redefinição
          </button>
        </form>
      )}
      <p className="muted">
        <Link to="/entrar">Voltar para o login</Link>
      </p>
    </section>
  );
}

export function ResetPasswordPage() {
  const token = useTokenFromUrl();
  const reset = useMutation({
    mutationFn: (password: string) => api.resetPassword({ token: token ?? '', password }),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    reset.mutate(String(new FormData(event.currentTarget).get('password')));
  };

  if (!token) {
    return (
      <section className="auth card">
        <h1>Redefinir senha</h1>
        <p className="alert">Link inválido. Peça um novo em “Esqueci minha senha”.</p>
        <Link to="/esqueci-senha">Esqueci minha senha</Link>
      </section>
    );
  }

  return (
    <section className="auth card">
      <h1>Redefinir senha</h1>
      {reset.isSuccess ? (
        <>
          <p className="success" role="status">
            Senha alterada. Todas as sessões abertas foram encerradas.
          </p>
          <Link to="/entrar">Entrar</Link>
        </>
      ) : (
        <form onSubmit={handleSubmit}>
          <NewPasswordInput name="password" label="Nova senha" />
          <ErrorMessage error={reset.error} />
          <button type="submit" disabled={reset.isPending}>
            Salvar nova senha
          </button>
        </form>
      )}
    </section>
  );
}
