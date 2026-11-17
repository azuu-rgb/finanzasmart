import { Inject, Injectable, Logger } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import { Env } from '../../config/env';
import { ENV } from '../db/database.service';

/** Puerto de salida de correo: los servicios dependen de esta clase abstracta, no de nodemailer. */
export abstract class Mailer {
  abstract enviarCodigoVerificacion(para: string, nombre: string, codigo: string, minutos: number): Promise<void>;
  abstract enviarInvitacion(
    para: string,
    d: { invitador: string; familia: string; rol: string; enlace: string; dias: number },
  ): Promise<void>;
}

export function plantillaCodigo(nombre: string, codigo: string, minutos: number) {
  return {
    subject: `Tu código de verificación de FinanzasSmart: ${codigo}`,
    text: `Hola ${nombre},\n\nTu código de verificación es: ${codigo}\n\nVence en ${minutos} minutos. Si no creaste una cuenta, ignora este mensaje.\n\nFinanzasSmart`,
    html: `<p>Hola ${escapar(nombre)},</p><p>Tu código de verificación es:</p><p style="font-size:28px;letter-spacing:4px"><b>${codigo}</b></p><p>Vence en ${minutos} minutos. Si no creaste una cuenta, ignora este mensaje.</p>`,
  };
}

export function plantillaInvitacion(d: { invitador: string; familia: string; rol: string; enlace: string; dias: number }) {
  const enlaceHtml = escapar(d.enlace);
  return {
    subject: `Invitación a la familia ${d.familia} en FinanzasSmart`,
    text: `Hola,\n\n${d.invitador} te invita a unirte a la familia ${d.familia} en FinanzasSmart con el rol ${d.rol}.\n\nAcepta la invitación en este enlace:\n${d.enlace}\n\nLa invitación vence en ${d.dias} días.\n\nFinanzasSmart`,
    html: `<p>Hola,</p><p><b>${escapar(d.invitador)}</b> te invita a unirte a la familia <b>${escapar(d.familia)}</b> en FinanzasSmart con el rol <b>${escapar(d.rol)}</b>.</p><p><a href="${enlaceHtml}">Aceptar invitación</a></p><p>La invitación vence en ${d.dias} días.</p>`,
  };
}

/** Opciones de nodemailer: sin credenciales (Mailpit local) no se usa TLS; con credenciales se exige TLS (465 directo o STARTTLS en 587). */
export function opcionesSmtp(smtp: Env['smtp']): SMTPTransport.Options {
  if (!smtp.user) return { host: smtp.host, port: smtp.port, secure: false, ignoreTLS: true };
  return { host: smtp.host, port: smtp.port, secure: smtp.port === 465, requireTLS: smtp.port !== 465, auth: { user: smtp.user, pass: smtp.pass ?? '' }, connectionTimeout: 15_000 };
}

@Injectable()
export class SmtpMailer extends Mailer {
  private readonly log = new Logger(SmtpMailer.name);
  private readonly transport: Transporter;
  private readonly from: string;
  constructor(@Inject(ENV) env: Env) {
    super();
    this.transport = createTransport(opcionesSmtp(env.smtp));
    this.from = env.smtp.from;
    if (env.smtp.user) // aviso temprano si las credenciales están mal, sin tumbar el arranque
      this.transport.verify().then(() => this.log.log(`SMTP listo (${env.smtp.host}:${env.smtp.port})`),
        (e) => this.log.error(`No se pudo autenticar con el servidor SMTP: ${e.message}`));
  }

  async enviarCodigoVerificacion(para: string, nombre: string, codigo: string, minutos: number) {
    const plantilla = plantillaCodigo(nombre, codigo, minutos);
    await this.transport.sendMail({
      from: this.from,
      to: para,
      subject: plantilla.subject,
      text: plantilla.text,
      html: plantilla.html,
    });
    this.log.log(`Código de verificación enviado a ${para.replace(/(.).+(@.+)/, '$1***$2')}`);
  }

  async enviarInvitacion(
    para: string,
    d: { invitador: string; familia: string; rol: string; enlace: string; dias: number },
  ) {
    const plantilla = plantillaInvitacion(d);
    await this.transport.sendMail({
      from: this.from,
      to: para,
      subject: plantilla.subject,
      text: plantilla.text,
      html: plantilla.html,
    });
    this.log.log(`Invitación enviada a ${para.replace(/(.).+(@.+)/, '$1***$2')}`);
  }
}

export class BrevoMailer extends Mailer {
  private readonly log = new Logger(BrevoMailer.name);

  constructor(
    private readonly env: Env,
    private readonly fetcher: typeof fetch = fetch,
    private readonly timeoutMs = 10_000,
  ) { super(); }

  async enviarCodigoVerificacion(para: string, nombre: string, codigo: string, minutos: number) {
    await this.enviar(para, plantillaCodigo(nombre, codigo, minutos));
  }

  async enviarInvitacion(
    para: string,
    d: { invitador: string; familia: string; rol: string; enlace: string; dias: number },
  ) {
    await this.enviar(para, plantillaInvitacion(d));
  }

  private async enviar(para: string, plantilla: { subject: string; text: string; html: string }) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.env.brevoApiKey ?? '',
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { email: this.env.mailFromEmail, name: this.env.mailFromName },
          to: [{ email: para }],
          subject: plantilla.subject,
          textContent: plantilla.text,
          htmlContent: plantilla.html,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const respuesta = await response.json().catch(() => undefined) as { code?: unknown; message?: unknown } | undefined;
        const detalles = JSON.stringify({
          code: typeof respuesta?.code === 'string' ? respuesta.code : 'desconocido',
          message: typeof respuesta?.message === 'string' ? respuesta.message : 'sin detalle',
        }).slice(0, 200);
        const mensaje = `Brevo rechazó el correo (HTTP ${response.status}): ${detalles}`;
        this.log.error(mensaje);
        throw new Error(mensaje);
      }
    } catch (error) {
      if (controller.signal.aborted) throw new Error('Brevo no respondió dentro del tiempo límite');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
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

  async enviarInvitacion(
    para: string,
    d: { invitador: string; familia: string; rol: string; enlace: string; dias: number },
  ) {
    this.log.warn(`Invitación para ${para} a ${d.familia}, rol ${d.rol}, enviada por ${d.invitador} (vigencia ${d.dias} días; enlace no registrado)`);
  }
}
