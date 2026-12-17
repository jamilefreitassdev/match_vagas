import { apiRequest, ApiError, setSession } from './client';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const session = {
  accessToken: 'novo-token',
  user: {
    id: '1',
    email: 'a@a.com',
    name: 'A',
    role: 'user' as const,
    emailVerified: true,
    twoFactorEnabled: false,
    createdAt: '',
  },
};

describe('apiRequest', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    setSession(null);
  });

  it('renova o token uma única vez e repete a requisição após 401', async () => {
    setSession({ ...session, accessToken: 'expirado' });
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(401, { statusCode: 401, message: 'Token inválido' }))
      .mockResolvedValueOnce(jsonResponse(200, session))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    await expect(apiRequest('/auth/me')).resolves.toEqual({ ok: true });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1]![0]).toBe('/api/auth/refresh');
    const retried = fetchMock.mock.calls[2]![1]!.headers as Record<string, string>;
    expect(retried.Authorization).toBe('Bearer novo-token');
  });

  it('converte erros da API em ApiError com as mensagens', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(400, { statusCode: 400, message: ['E-mail inválido'] }),
    );

    const error = await apiRequest('/auth/login', { method: 'POST', body: {} }).catch((err: unknown) => err);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).messages).toEqual(['E-mail inválido']);
  });

  it('preserva o código de erro enviado pela API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(403, { statusCode: 403, message: 'Confirme seu e-mail', code: 'EMAIL_NOT_VERIFIED' }),
    );

    const error = await apiRequest('/auth/login', { method: 'POST', body: {} }).catch((err: unknown) => err);
    expect((error as ApiError).code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('ignora código de erro que não seja texto', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(400, { statusCode: 400, message: 'x', code: 42 }),
    );

    const error = await apiRequest('/auth/login', { method: 'POST', body: {} }).catch((err: unknown) => err);
    expect((error as ApiError).code).toBeUndefined();
  });
});
