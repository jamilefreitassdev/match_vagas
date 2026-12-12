import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { setSession } from '../api/client';
import { api } from '../api/endpoints';
import { ErrorMessage } from './ErrorMessage';

export function DeleteAccount() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');

  const remove = useMutation({
    mutationFn: () => api.deleteAccount(password),
    onSuccess: () => {
      setSession(null);
      navigate('/', { replace: true });
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    remove.mutate();
  };

  if (!open) {
    return (
      <button type="button" className="link danger-link" onClick={() => setOpen(true)}>
        Excluir minha conta
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="danger-zone">
      <p>Sua conta, seu currículo e suas sessões serão apagados. Esta ação não pode ser desfeita.</p>
      <label>
        Confirme sua senha
        <input
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      <ErrorMessage error={remove.error} />
      <div className="actions">
        <button type="submit" className="danger" disabled={remove.isPending || !password}>
          Excluir conta
        </button>
        <button type="button" className="link" onClick={() => setOpen(false)}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
