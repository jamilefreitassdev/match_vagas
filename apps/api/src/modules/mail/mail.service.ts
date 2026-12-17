import { Inject, Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';
import { sha256Hex } from '../../common/crypto/tokens.js';
import type { AttemptStore } from '../../common/redis/attempt-store.js';
import { ATTEMPT_STORE } from '../../common/redis/redis.module.js';
import { MAIL_TRANSPORT, type MailTransport } from './mail-transport.js';

export const MAX_EMAILS_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    @Inject(MAIL_TRANSPORT) private readonly transport: MailTransport,
    @Inject(ATTEMPT_STORE) private readonly attempts: AttemptStore,
    private readonly config: AppConfigService,
  ) {}

  sendEmailVerification(to: string, name: string, token: string): void {
    const link = this.link('/confirmar-email', token);
    this.dispatch(to, 'Confirme seu e-mail no MatchVagas', [
      `Olá, ${name}!`,
      '',
      'Para ativar sua conta no MatchVagas, abra o link abaixo. Ele vale por 24 horas:',
      link,
      '',
      'Se você não criou esta conta, ignore este e-mail.',
    ]);
  }

  sendAccountAlreadyExists(to: string, name: string): void {
    this.dispatch(to, 'Tentativa de cadastro com seu e-mail', [
      `Olá, ${name}!`,
      '',
      'Alguém tentou criar uma conta no MatchVagas com este e-mail, mas você já tem uma.',
      `Se foi você, entre em ${this.config.get('APP_URL')}/entrar ou recupere a senha em ${this.config.get('APP_URL')}/esqueci-senha.`,
      '',
      'Se não foi você, nenhuma ação é necessária.',
    ]);
  }

  sendPasswordReset(to: string, name: string, token: string): void {
    const link = this.link('/redefinir-senha', token);
    this.dispatch(to, 'Redefinição de senha do MatchVagas', [
      `Olá, ${name}!`,
      '',
      'Recebemos um pedido para redefinir sua senha. O link abaixo vale por 30 minutos e só pode ser usado uma vez:',
      link,
      '',
      'Se você não pediu a redefinição, ignore este e-mail. Sua senha continua a mesma.',
    ]);
  }

  sendPasswordChanged(to: string, name: string): void {
    this.dispatch(to, 'Sua senha do MatchVagas foi alterada', [
      `Olá, ${name}!`,
      '',
      'A senha da sua conta acabou de ser alterada e todas as sessões abertas foram encerradas.',
      `Se não foi você, redefina a senha agora em ${this.config.get('APP_URL')}/esqueci-senha.`,
    ]);
  }

  sendTwoFactorChanged(to: string, name: string, enabled: boolean): void {
    this.dispatch(
      to,
      enabled
        ? 'Verificação em duas etapas ativada'
        : 'Verificação em duas etapas desativada',
      [
        `Olá, ${name}!`,
        '',
        enabled
          ? 'A verificação em duas etapas foi ativada na sua conta do MatchVagas.'
          : 'A verificação em duas etapas foi desativada na sua conta do MatchVagas.',
        'Se não foi você, redefina sua senha imediatamente.',
      ],
    );
  }

  private link(path: string, token: string): string {
    const url = new URL(path, this.config.get('APP_URL'));
    url.searchParams.set('token', token);
    return url.toString();
  }

  private dispatch(to: string, subject: string, lines: string[]): void {
    void this.deliver(to, subject, lines.join('\n')).catch((error: unknown) => {
      this.logger.error({ err: error }, 'Falha ao enviar e-mail');
    });
  }

  private async deliver(
    to: string,
    subject: string,
    text: string,
  ): Promise<void> {
    const quota = await this.attempts.hit(
      `mail:${sha256Hex(to.toLowerCase())}`,
      HOUR_MS,
    );
    if (quota.count > MAX_EMAILS_PER_HOUR) {
      this.logger.warn(
        'Limite de e-mails por hora atingido para um destinatário',
      );
      return;
    }
    await this.transport.send(this.config.get('MAIL_FROM'), {
      to,
      subject,
      text,
    });
  }
}
