import { Logger } from '@nestjs/common';
import { loadEnv } from '../../src/config/env';
import { BrevoMailer } from '../../src/common/mail/mailer';

const env = loadEnv({
  DATABASE_URL: 'postgresql://finanzas:finanzas@localhost:5432/finanzasmart_test',
  MAIL_DRIVER: 'brevo',
  BREVO_API_KEY: 'test-key-not-a-real-secret',
  MAIL_FROM_EMAIL: 'avisos@example.com',
  MAIL_FROM_NAME: 'FinanzasSmart Pruebas',
});

describe('BrevoMailer', () => {
  afterEach(() => jest.restoreAllMocks());

  it('envía el código usando el remitente, y contenido HTML y texto', async () => {
    const fetcher: typeof fetch = jest.fn(async () => new Response('', { status: 201 }));
    const mailer = new BrevoMailer(env, fetcher);

    await mailer.enviarCodigoVerificacion('persona@example.com', 'Ana', 'ABCD1234', 10);

    expect(fetcher).toHaveBeenCalledWith('https://api.brevo.com/v3/smtp/email', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'api-key': 'test-key-not-a-real-secret' }),
    }));
    const init = (fetcher as jest.Mock).mock.calls[0][1] as RequestInit;
    const cuerpo = JSON.parse(String(init.body));
    expect(cuerpo.sender).toEqual({ email: 'avisos@example.com', name: 'FinanzasSmart Pruebas' });
    expect(cuerpo.to).toEqual([{ email: 'persona@example.com' }]);
    expect(cuerpo.textContent).toContain('ABCD1234');
    expect(cuerpo.htmlContent).toContain('<b>ABCD1234</b>');
  });

  it('envía invitaciones con enlace seguro en texto y HTML', async () => {
    const fetcher: typeof fetch = jest.fn(async () => new Response('', { status: 201 }));
    const mailer = new BrevoMailer(env, fetcher);

    await mailer.enviarInvitacion('persona@example.com', {
      invitador: 'Ana', familia: 'Familia Pérez', rol: 'EDITOR',
      enlace: 'https://finanzasmart.example/invitaciones/token', dias: 7,
    });

    const cuerpo = JSON.parse(String(((fetcher as jest.Mock).mock.calls[0][1] as RequestInit).body));
    expect(cuerpo.textContent).toContain('https://finanzasmart.example/invitaciones/token');
    expect(cuerpo.htmlContent).toContain('href="https://finanzasmart.example/invitaciones/token"');
  });

  it('incluye code y message de Brevo en error y log sin registrar contenido sensible', async () => {
    const fetcher: typeof fetch = jest.fn(async () => new Response(JSON.stringify({
      code: 'unauthorized',
      message: 'Invalid API key',
      data: { htmlContent: 'contenido confidencial del correo' },
    }), { status: 401 }));
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const mailer = new BrevoMailer(env, fetcher);

    await expect(mailer.enviarCodigoVerificacion('persona@example.com', 'Ana', 'ABCD1234', 10))
      .rejects.toThrow('Brevo rechazó el correo (HTTP 401): {"code":"unauthorized","message":"Invalid API key"}');
    await expect(mailer.enviarInvitacion('persona@example.com', {
      invitador: 'Ana', familia: 'Familia Pérez', rol: 'EDITOR', enlace: 'https://example.com/token', dias: 7,
    })).rejects.toThrow('Brevo rechazó el correo (HTTP 401): {"code":"unauthorized","message":"Invalid API key"}');

    expect(logError).toHaveBeenCalledTimes(2);
    for (const [mensaje] of logError.mock.calls) {
      expect(mensaje).toContain('"code":"unauthorized"');
      expect(mensaje).toContain('"message":"Invalid API key"');
      expect(mensaje).not.toContain('test-key-not-a-real-secret');
      expect(mensaje).not.toContain('contenido confidencial del correo');
      expect(mensaje).not.toContain('api-key');
    }
  });

  it('limita a 200 caracteres los detalles extraídos del error HTTP', async () => {
    const fetcher: typeof fetch = jest.fn(async () => new Response(JSON.stringify({
      code: 'bad_request',
      message: 'x'.repeat(500),
      body: 'contenido del correo que no debe registrarse',
    }), { status: 400 }));
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const mailer = new BrevoMailer(env, fetcher);

    let mensajeError = '';
    try {
      await mailer.enviarCodigoVerificacion('persona@example.com', 'Ana', 'ABCD1234', 10);
    } catch (error) {
      mensajeError = (error as Error).message;
    }
    const detalleError = mensajeError.slice(mensajeError.indexOf('{'));
    const mensajeLog = String(logError.mock.calls[0][0]);
    const detalleLog = mensajeLog.slice(mensajeLog.indexOf('{'));
    expect(mensajeError).toContain('Brevo rechazó el correo (HTTP 400)');
    expect(detalleError).toHaveLength(200);
    expect(detalleLog).toHaveLength(200);
    expect(mensajeLog).not.toContain('contenido del correo');
  });

  it('cancela el fetch y reporta timeout', async () => {
    let abortada = false;
    const fetcher: typeof fetch = jest.fn((_url, init) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        abortada = true;
        reject(new DOMException('Aborted', 'AbortError'));
      });
    }));
    const mailer = new BrevoMailer(env, fetcher, 5);

    await expect(mailer.enviarCodigoVerificacion('persona@example.com', 'Ana', 'ABCD1234', 10))
      .rejects.toThrow('Brevo no respondió dentro del tiempo límite');
    expect(abortada).toBe(true);
  });
});
