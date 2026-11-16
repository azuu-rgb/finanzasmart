import { existsSync } from 'fs';
import { join } from 'path';
import { Ctx, cerrar, datosRegistro, iniciar } from './harness';

let c: Ctx;
const variablesPrevias = {
  serveWeb: process.env.SERVE_WEB,
  cookiePath: process.env.COOKIE_PATH,
  webDistPath: process.env.WEB_DIST_PATH,
};

beforeAll(async () => {
  process.env.SERVE_WEB = '1';
  process.env.COOKIE_PATH = '/api/auth';
  process.env.WEB_DIST_PATH = join(__dirname, '../fixtures/web-dist');
  if (!existsSync(join(process.env.WEB_DIST_PATH, 'index.html'))) throw new Error('Falta fixture web para pruebas');
  c = await iniciar();
});

afterAll(async () => {
  await cerrar(c);
  if (variablesPrevias.serveWeb === undefined) delete process.env.SERVE_WEB;
  else process.env.SERVE_WEB = variablesPrevias.serveWeb;
  if (variablesPrevias.cookiePath === undefined) delete process.env.COOKIE_PATH;
  else process.env.COOKIE_PATH = variablesPrevias.cookiePath;
  if (variablesPrevias.webDistPath === undefined) delete process.env.WEB_DIST_PATH;
  else process.env.WEB_DIST_PATH = variablesPrevias.webDistPath;
});

describe('servicio integrado web y API', () => {
  it('sirve la SPA y conserva login, refresh y logout bajo /api/auth', async () => {
    await c.http.get('/').expect(200).expect(/web-test/);
    await c.http.get('/invitaciones/token-demo').expect(200).expect(/web-test/);
    await c.http.get('/api/healthz').expect(200).expect({ estado: 'ok' });

    const datos = datosRegistro();
    await c.http.post('/api/auth/registro').send(datos).expect(201);
    const verificada = await c.http.post('/api/auth/verificar').send({
      correo: datos.correo,
      codigo: c.mail.ultimoCodigo(datos.correo),
    }).expect(200);
    expect(verificada.headers['set-cookie'][0]).toContain('Path=/api/auth');

    const login = await c.http.post('/api/auth/login').send({
      correo: datos.correo,
      password: datos.password,
    }).expect(200);
    const cookieLogin = String(login.headers['set-cookie'][0]).split(';')[0];
    expect(login.headers['set-cookie'][0]).toContain('Path=/api/auth');

    const refresh = await c.http.post('/api/auth/refresh').set('Cookie', cookieLogin).expect(200);
    const cookieRefresh = String(refresh.headers['set-cookie'][0]).split(';')[0];
    expect(refresh.headers['set-cookie'][0]).toContain('Path=/api/auth');

    const logout = await c.http.post('/api/auth/logout').set('Cookie', cookieRefresh).expect(204);
    expect(logout.headers['set-cookie'][0]).toContain('Path=/api/auth');
    await c.http.post('/api/auth/refresh').set('Cookie', cookieRefresh).expect(401);
  });
});
