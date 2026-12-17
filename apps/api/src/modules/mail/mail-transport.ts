import { Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

export interface MailTransport {
  send(from: string, message: MailMessage): Promise<void>;
}

export const MAIL_TRANSPORT = Symbol('MAIL_TRANSPORT');

export class SmtpMailTransport implements MailTransport {
  private readonly transporter: Transporter;

  constructor(url: string) {
    this.transporter = nodemailer.createTransport(url);
  }

  async send(from: string, message: MailMessage): Promise<void> {
    await this.transporter.sendMail({ from, ...message });
  }
}

export class MemoryMailTransport implements MailTransport {
  readonly sent: MailMessage[] = [];

  send(_from: string, message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  lastTo(to: string): MailMessage | undefined {
    return [...this.sent].reverse().find((message) => message.to === to);
  }
}

export class LogMailTransport implements MailTransport {
  private readonly logger = new Logger('Mail');

  send(_from: string, message: MailMessage): Promise<void> {
    this.logger.warn(
      `SMTP não configurado. E-mail para ${message.to} - ${message.subject}\n${message.text}`,
    );
    return Promise.resolve();
  }
}
