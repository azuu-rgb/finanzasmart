import { Global, Module } from '@nestjs/common';
import { Env } from '../../config/env';
import { ENV } from '../db/database.service';
import { BrevoMailer, ConsoleMailer, Mailer, SmtpMailer } from './mailer';

@Global()
@Module({
  providers: [{
    provide: Mailer,
    inject: [ENV],
    useFactory: (env: Env) => {
      if (env.mailDriver === 'console') return new ConsoleMailer();
      if (env.mailDriver === 'brevo') return new BrevoMailer(env);
      return new SmtpMailer(env);
    },
  }],
  exports: [Mailer],
})
export class MailModule {}
