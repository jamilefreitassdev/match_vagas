import {
  type ArgumentsHost,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { AccountLockedException } from '../../modules/auth/login-attempts/login-attempts.service.js';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

function hostWithResponse() {
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    setHeader: vi.fn(),
  };
  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => ({ originalUrl: '/api/teste' }),
    }),
  } as unknown as ArgumentsHost;
  return { host, response };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('esconde detalhes de erros inesperados', () => {
    const { host, response } = hostWithResponse();
    filter.catch(new Error('senha do banco: hunter2 em /app/src/db.ts'), host);

    expect(response.status).toHaveBeenCalledWith(500);
    const body = JSON.stringify(response.json.mock.calls[0][0]);
    expect(body).not.toMatch(/hunter2|db\.ts|stack/);
  });

  it('mantém as mensagens de validação', () => {
    const { host, response } = hostWithResponse();
    filter.catch(new BadRequestException(['E-mail inválido']), host);

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json.mock.calls[0][0]).toMatchObject({
      message: ['E-mail inválido'],
    });
  });

  it('repassa o status de exceções HTTP', () => {
    const { host, response } = hostWithResponse();
    filter.catch(new NotFoundException('Vaga não encontrada'), host);
    expect(response.status).toHaveBeenCalledWith(404);
  });

  it('envia Retry-After em bloqueios temporários', () => {
    const { host, response } = hostWithResponse();
    filter.catch(new AccountLockedException(120), host);

    expect(response.status).toHaveBeenCalledWith(429);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', '120');
  });
});
