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

  it('reporta el estado HTTP sin incluir secretos ni cuerpo remoto', async () => {
    const fetcher: typeof fetch = jest.fn(async () => new Response('body con datos sensibles', { status: 401 }));
    const mailer = new BrevoMailer(env, fetcher);

    await expect(mailer.enviarCodigoVerificacion('persona@example.com', 'Ana', 'ABCD1234', 10))
      .rejects.toThrow('Brevo rechazó el correo (HTTP 401)');
    await expect(mailer.enviarInvitacion('persona@example.com', {
      invitador: 'Ana', familia: 'Familia Pérez', rol: 'EDITOR', enlace: 'https://example.com/token', dias: 7,
    })).rejects.toThrow('Brevo rechazó el correo (HTTP 401)');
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
