import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { setSession } from '../api/client';
import { api } from '../api/endpoints';
import type { TwoFactorSetup } from '../api/types';
import { DeleteAccount } from '../components/DeleteAccount';
import { ErrorMessage } from '../components/ErrorMessage';

const ME_KEY = ['me'] as const;

function ChangePasswordForm() {
  const change = useMutation({
    mutationFn: (body: { currentPassword: string; newPassword: string }) => api.changePassword(body),
    onSuccess: (session) => setSession(session),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    change.mutate(
      { currentPassword: String(data.get('currentPassword')), newPassword: String(data.get('newPassword')) },
      { onSuccess: () => form.reset() },
    );
  };

  return (
    <form onSubmit={handleSubmit}>
      <h2>Alterar senha</h2>
      <label>
        Senha atual
        <input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      <label>
        Nova senha
        <input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
          maxLength={128}
          aria-describedby="new-password-hint"
        />
        <small id="new-password-hint" className="muted">
          Mínimo de 10 caracteres, com letras e números. As outras sessões serão encerradas.
        </small>
      </label>
      <ErrorMessage error={change.error} />
      {change.isSuccess && (
        <p className="success" role="status">
          Senha alterada.
        </p>
      )}
      <button type="submit" disabled={change.isPending}>
        Alterar senha
      </button>
    </form>
  );
}

function QrCodeImage({ value }: { value: string }) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { margin: 1, width: 200 })
      .then((url) => active && setDataUrl(url))
      .catch(() => active && setDataUrl(null));
    return () => {
      active = false;
    };
  }, [value]);

  if (!dataUrl) return null;
  return <img src={dataUrl} width={200} height={200} alt="QR code para o aplicativo autenticador" />;
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div>
      <p className="success" role="status">
        Verificação em duas etapas ativada.
      </p>
      <p>
        Guarde estes códigos de recuperação em um lugar seguro. Cada um funciona uma única vez se você perder
        o acesso ao aplicativo. Eles não serão mostrados de novo.
      </p>
      <ul className="recovery-codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onDone}>
        Já guardei os códigos
      </button>
    </div>
  );
}

function EnableTwoFactor() {
  const queryClient = useQueryClient();
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);

  const start = useMutation({
    mutationFn: (password: string) => api.startTwoFactorSetup(password),
    onSuccess: setSetup,
  });
  const enable = useMutation({
    mutationFn: (code: string) => api.enableTwoFactor(code),
    onSuccess: ({ recoveryCodes: codes }) => {
      setSetup(null);
      setRecoveryCodes(codes);
    },
  });

  if (recoveryCodes) {
    return (
      <RecoveryCodes
        codes={recoveryCodes}
        onDone={() => void queryClient.invalidateQueries({ queryKey: ME_KEY })}
      />
    );
  }

  if (setup) {
    const handleEnable = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      enable.mutate(String(new FormData(event.currentTarget).get('code')).trim());
    };
    return (
      <form onSubmit={handleEnable}>
        <p>Escaneie o QR code no seu aplicativo autenticador (Google Authenticator, Aegis, 1Password…).</p>
        <QrCodeImage value={setup.otpauthUrl} />
        <p className="muted">
          Se não puder escanear, digite esta chave: <code>{setup.secret}</code>
        </p>
        <label>
          Código de 6 dígitos
          <input
            name="code"
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
            maxLength={6}
          />
        </label>
        <ErrorMessage error={enable.error} />
        <button type="submit" disabled={enable.isPending}>
          Confirmar e ativar
        </button>
      </form>
    );
  }

  const handleStart = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    start.mutate(String(new FormData(event.currentTarget).get('password')));
  };

  return (
    <form onSubmit={handleStart}>
      <p className="muted">Proteja a conta com um código do aplicativo autenticador além da senha.</p>
      <label>
        Confirme sua senha
        <input name="password" type="password" autoComplete="current-password" required maxLength={128} />
      </label>
      <ErrorMessage error={start.error} />
      <button type="submit" disabled={start.isPending}>
        Ativar verificação em duas etapas
      </button>
    </form>
  );
}

function DisableTwoFactor() {
  const queryClient = useQueryClient();
  const disable = useMutation({
    mutationFn: (body: { password: string; code: string }) => api.disableTwoFactor(body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    disable.mutate({ password: String(data.get('password')), code: String(data.get('code')).trim() });
  };

  return (
    <form onSubmit={handleSubmit}>
      <p className="success">A verificação em duas etapas está ativa.</p>
      <label>
        Senha
        <input name="password" type="password" autoComplete="current-password" required maxLength={128} />
      </label>
      <label>
        Código do aplicativo ou de recuperação
        <input name="code" autoComplete="one-time-code" required minLength={6} maxLength={20} />
      </label>
      <ErrorMessage error={disable.error} />
      <button type="submit" className="danger" disabled={disable.isPending}>
        Desativar
      </button>
    </form>
  );
}

export function SecurityPage() {
  const me = useQuery({ queryKey: ME_KEY, queryFn: api.me });

  return (
    <div className="layout-sidebar">
      <section className="card">
        <h1>Segurança da conta</h1>
        <ChangePasswordForm />
      </section>
      <aside className="card">
        <h2>Verificação em duas etapas</h2>
        {me.isPending && <p className="muted">Carregando…</p>}
        <ErrorMessage error={me.error} />
        {me.data && (me.data.twoFactorEnabled ? <DisableTwoFactor /> : <EnableTwoFactor />)}
        <hr />
        <h2>Excluir conta</h2>
        <DeleteAccount />
      </aside>
    </div>
  );
}
