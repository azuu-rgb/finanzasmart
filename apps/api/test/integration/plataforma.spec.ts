import { Ctx, cerrar, iniciar } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

describe('endpoints de plataforma', () => {
  it('/healthz responde ok sin tocar la base de datos', async () => {
    const r = await c.http.get('/healthz').expect(200);
    expect(r.body).toEqual({ estado: 'ok' });
  });
  it('/readyz confirma la conexión con la base de datos', async () => {
    const r = await c.http.get('/readyz').expect(200);
    expect(r.body).toEqual({ estado: 'ok', bd: 'ok' });
  });
  it('/version informa la versión también en la cabecera X-App-Version', async () => {
    const r = await c.http.get('/version').expect(200);
    expect(r.headers['x-app-version']).toBe(r.body.version);
  });
});
