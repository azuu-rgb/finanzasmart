import { Global, Module } from '@nestjs/common';
import { ENV } from '../db/database.service';
import { Env } from '../../config/env';
import { ConsoleMailer, Mailer, SmtpMailer } from './mailer';

@Global()
@Module({
  providers: [
    SmtpMailer, ConsoleMailer,
    { provide: Mailer, inject: [ENV, SmtpMailer, ConsoleMailer], useFactory: (env: Env, smtp: SmtpMailer, cons: ConsoleMailer) => (env.mailDriver === 'console' ? cons : smtp) },
  ],
  exports: [Mailer],
})
export class MailModule {}
