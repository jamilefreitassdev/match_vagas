import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  LogMailTransport,
  MAIL_TRANSPORT,
  type MailTransport,
  MemoryMailTransport,
  SmtpMailTransport,
} from './mail-transport.js';
import { MailService } from './mail.service.js';

@Global()
@Module({
  providers: [
    MailService,
    {
      provide: MAIL_TRANSPORT,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): MailTransport => {
        const url = config.get('SMTP_URL');
        if (url) return new SmtpMailTransport(url);
        return config.get('NODE_ENV') === 'test'
          ? new MemoryMailTransport()
          : new LogMailTransport();
      },
    },
  ],
  exports: [MailService, MAIL_TRANSPORT],
})
export class MailModule {}
