export interface Env {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  codePepper: string;
  webBaseUrl: string;
  mailDriver: 'smtp' | 'console';
  smtp: { host: string; port: number; from: string; user?: string; pass?: string };
  throttle: boolean;
  cookieSecure: boolean;
}

/** Lee y valida la configuración desde variables de entorno (12-factor). */
export function loadEnv(src: NodeJS.ProcessEnv = process.env): Env {
  const prod = src.NODE_ENV === 'production';
  const req = (k: string, dev?: string): string => {
    const v = src[k] ?? (prod ? undefined : dev);
    if (!v) throw new Error(`Falta la variable de entorno ${k}`);
    return v;
  };
  const jwtSecret = req('JWT_SECRET', 'dev-secret-solo-para-desarrollo-local-0123456789');
  if (prod && jwtSecret.length < 32) throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
  return {
    port: Number(src.PORT ?? 3000),
    databaseUrl: req('DATABASE_URL', 'postgres://finanzas:finanzas@localhost:5432/finanzasmart'),
    jwtSecret,
    codePepper: req('CODE_PEPPER', 'dev-pepper-solo-para-desarrollo'),
    webBaseUrl: (src.WEB_BASE_URL ?? 'http://localhost:8080').replace(/\/+$/, ''),
    mailDriver: src.MAIL_DRIVER === 'console' && !prod ? 'console' : 'smtp',
    smtp: {
      host: src.SMTP_HOST ?? 'localhost',
      port: Number(src.SMTP_PORT ?? 1025),
      user: src.SMTP_USER || undefined,
      pass: src.SMTP_PASS || undefined,
      // Con un servidor real, el remitente suele tener que coincidir con la cuenta autenticada.
      from: src.SMTP_FROM || (src.SMTP_USER ? `FinanzasSmart <${src.SMTP_USER}>` : 'FinanzasSmart <no-responder@finanzasmart.local>'),
    },
    throttle: src.DISABLE_THROTTLE !== '1',
    // En local con HTTP (Docker Compose en localhost) se desactiva con COOKIE_SECURE=false.
    cookieSecure: src.COOKIE_SECURE ? src.COOKIE_SECURE === 'true' : prod,
  };
}
