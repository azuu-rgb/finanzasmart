export interface Env {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  codePepper: string;
  webBaseUrl: string;
  mailDriver: 'smtp' | 'console' | 'brevo';
  smtp: { host: string; port: number; from: string; user?: string; pass?: string };
  throttle: boolean;
  cookieSecure: boolean;
  cookiePath: string;
  trustProxy: number;
  serveWeb: boolean;
  webDistPath?: string;
  brevoApiKey?: string;
  mailFromEmail: string;
  mailFromName: string;
  /** Clave de la API de Gemini (Google AI Studio). Sin ella, los consejos se generan por reglas. */
  geminiApiKey?: string;
  geminiModel: string;
  /** Modelo que se prueba si el principal está saturado (503) o falla; vacío lo desactiva. */
  geminiModelRespaldo?: string;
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
  const configuredMailDriver = src.MAIL_DRIVER;
  if (configuredMailDriver && !['smtp', 'console', 'brevo'].includes(configuredMailDriver))
    throw new Error('MAIL_DRIVER debe ser smtp, console o brevo');
  const mailDriver = configuredMailDriver === 'console' || configuredMailDriver === 'brevo'
    ? configuredMailDriver
    : 'smtp';
  if (prod && mailDriver === 'console') throw new Error('MAIL_DRIVER=console no está permitido en producción');
  const brevoApiKey = src.BREVO_API_KEY || undefined;
  if (mailDriver === 'brevo' && !brevoApiKey) throw new Error('Falta la variable de entorno BREVO_API_KEY');
  const trustProxy = Number(src.TRUST_PROXY ?? 0);
  if (!Number.isInteger(trustProxy) || trustProxy < 0) throw new Error('TRUST_PROXY debe ser un entero no negativo');
  return {
    port: Number(src.PORT ?? 3000),
    databaseUrl: req('DATABASE_URL', 'postgres://finanzas:finanzas@localhost:5432/finanzasmart'),
    jwtSecret,
    codePepper: req('CODE_PEPPER', 'dev-pepper-solo-para-desarrollo'),
    webBaseUrl: (src.WEB_BASE_URL ?? 'http://localhost:8080').replace(/\/+$/, ''),
    mailDriver,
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
    cookiePath: src.COOKIE_PATH || '/auth',
    trustProxy,
    serveWeb: src.SERVE_WEB === '1',
    webDistPath: src.WEB_DIST_PATH || undefined,
    brevoApiKey,
    mailFromEmail: src.MAIL_FROM_EMAIL || 'no-responder@finanzasmart.local',
    mailFromName: src.MAIL_FROM_NAME || 'FinanzasSmart',
    geminiApiKey: src.GEMINI_API_KEY || undefined,
    geminiModel: src.GEMINI_MODEL || 'gemini-3.5-flash-lite',
    geminiModelRespaldo: src.GEMINI_MODEL_RESPALDO === undefined ? 'gemini-flash-lite-latest' : src.GEMINI_MODEL_RESPALDO || undefined,
  };
}
