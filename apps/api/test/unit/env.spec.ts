import { loadEnv } from '../../src/config/env';

describe('configuración de despliegue', () => {
  it('usa modo local por defecto', () => {
    const env = loadEnv({ NODE_ENV: 'test' });
    expect(env.serveWeb).toBe(false);
    expect(env.cookiePath).toBe('/auth');
    expect(env.trustProxy).toBe(0);
  });

  it('habilita el modo web, ruta de cookie, TLS y proxy configurados', () => {
    const env = loadEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://user:pass@ep.neon.tech/db?sslmode=require',
      JWT_SECRET: 'x'.repeat(40),
      CODE_PEPPER: 'pepper',
      MAIL_DRIVER: 'brevo',
      BREVO_API_KEY: 'test-key',
      MAIL_FROM_EMAIL: 'avisos@example.com',
      MAIL_FROM_NAME: 'FinanzasSmart',
      SERVE_WEB: '1',
      COOKIE_PATH: '/api/auth',
      TRUST_PROXY: '1',
      COOKIE_SECURE: 'true',
    });
    expect(env).toMatchObject({
      serveWeb: true,
      cookiePath: '/api/auth',
      trustProxy: 1,
      cookieSecure: true,
      mailDriver: 'brevo',
      brevoApiKey: 'test-key',
    });
  });

  it('rechaza console en producción y exige la API key de Brevo', () => {
    expect(() => loadEnv({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(40), MAIL_DRIVER: 'console' }))
      .toThrow('MAIL_DRIVER=console no está permitido en producción');
    expect(() => loadEnv({ MAIL_DRIVER: 'brevo' })).toThrow('Falta la variable de entorno BREVO_API_KEY');
  });
});
