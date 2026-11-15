import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { Env } from '../../config/env';
import { ENV } from '../db/database.service';

/** Puerto de salida de correo: los servicios dependen de esta clase abstracta, no de nodemailer. */
export abstract class Mailer {
  abstract enviarCodigoVerificacion(para: string, nombre: string, codigo: string, minutos: number): Promise<void>;
}

@Injectable()
export class SmtpMailer extends Mailer {
  private readonly log = new Logger(SmtpMailer.name);
  private readonly transport: Transporter;
  private readonly from: string;
  constructor(@Inject(ENV) env: Env) {
    super();
    this.transport = createTransport({ host: env.smtp.host, port: env.smtp.port, secure: false, ignoreTLS: true });
    this.from = env.smtp.from;
  }

  async enviarCodigoVerificacion(para: string, nombre: string, codigo: string, minutos: number) {
    await this.transport.sendMail({
      from: this.from,
      to: para,
      subject: `Tu código de verificación de FinanzasSmart: ${codigo}`,
      text: `Hola ${nombre},\n\nTu código de verificación es: ${codigo}\n\nVence en ${minutos} minutos. Si no creaste una cuenta, ignora este mensaje.\n\nFinanzasSmart`,
      html: `<p>Hola ${escapar(nombre)},</p><p>Tu código de verificación es:</p><p style="font-size:28px;letter-spacing:4px"><b>${codigo}</b></p><p>Vence en ${minutos} minutos. Si no creaste una cuenta, ignora este mensaje.</p>`,
    });
    this.log.log(`Código de verificación enviado a ${para.replace(/(.).+(@.+)/, '$1***$2')}`);
  }
}

function escapar(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Solo desarrollo (MAIL_DRIVER=console): imprime el código en la consola en lugar de enviar correo. */
@Injectable()
export class ConsoleMailer extends Mailer {
  private readonly log = new Logger('CorreoDeDesarrollo');
  async enviarCodigoVerificacion(para: string, _nombre: string, codigo: string, minutos: number) {
    this.log.warn(`CODIGO para ${para}: ${codigo} (vence en ${minutos} min)`);
  }
}
