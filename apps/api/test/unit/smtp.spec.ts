import { loadEnv } from '../../src/config/env';
import { opcionesSmtp } from '../../src/common/mail/mailer';

describe('configuración SMTP', () => {
  it('sin credenciales (Mailpit): sin TLS ni autenticación', () => {
    const o = opcionesSmtp(loadEnv({ SMTP_HOST: 'mailpit', SMTP_PORT: '1025' } as any).smtp);
    expect(o).toMatchObject({ host: 'mailpit', port: 1025, secure: false, ignoreTLS: true });
    expect(o.auth).toBeUndefined();
  });
  it('Gmail en 587: STARTTLS obligatorio y autenticación; remitente = cuenta', () => {
    const env = loadEnv({ SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '587', SMTP_USER: 'azu@gmail.com', SMTP_PASS: 'abcd efgh ijkl mnop' } as any).smtp;
    const o = opcionesSmtp(env);
    expect(o).toMatchObject({ secure: false, requireTLS: true, auth: { user: 'azu@gmail.com', pass: 'abcd efgh ijkl mnop' } });
    expect(env.from).toBe('FinanzasSmart <azu@gmail.com>');
  });
  it('puerto 465: TLS directo', () => {
    const o = opcionesSmtp(loadEnv({ SMTP_HOST: 'smtp.x.com', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p' } as any).smtp);
    expect(o).toMatchObject({ secure: true, requireTLS: false });
  });
  it('SMTP_FROM explícito tiene prioridad', () => {
    expect(loadEnv({ SMTP_USER: 'a@b.mx', SMTP_FROM: 'Otro <x@y.mx>' } as any).smtp.from).toBe('Otro <x@y.mx>');
  });
});
