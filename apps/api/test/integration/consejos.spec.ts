import { fechaHoyMexico } from '../../src/modules/consejos/application/consejos.service';
import { DatosFinancieros, Consejo } from '../../src/modules/consejos/domain/consejos';
import { GENERADOR_CONSEJOS, GeneradorConsejos } from '../../src/modules/consejos/infrastructure/gemini.cliente';
import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

/** Doble del cliente de Gemini: no sale a internet. */
class GeneradorFalso implements GeneradorConsejos {
  readonly modelo = 'modelo-de-prueba';
  activo = true;
  fallar = false;
  recibidos: DatosFinancieros[] = [];
  disponible() { return this.activo; }
  async generar(datos: DatosFinancieros): Promise<{ consejos: Consejo[]; modelo: string }> {
    this.recibidos.push(datos);
    if (this.fallar) throw new Error('Gemini respondió HTTP 429');
    return {
      modelo: this.modelo,
      consejos: [{ titulo: 'Cocina en casa', mensaje: 'Reduce comidas fuera.', categoria: 'Alimentación', ahorroMensualEstimado: 250 }],
    };
  }
}

const ia = new GeneradorFalso();
let c: Ctx;
beforeAll(async () => { c = await iniciar((m) => m.overrideProvider(GENERADOR_CONSEJOS).useValue(ia)); });
afterAll(() => cerrar(c));
beforeEach(() => { ia.activo = true; ia.fallar = false; ia.recibidos = []; });

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Usuario con un gasto hoy en su espacio personal. */
async function conGasto(registrarGasto = true) {
  const { verificacion } = await usuarioActivo(c);
  const token = verificacion.body.accessToken as string;
  const usuarioId = verificacion.body.usuario.id as string;
  const espacioId = (await c.pool.query(
    `SELECT id FROM espacio_financiero WHERE tipo='PERSONAL' AND usuario_id=$1`, [usuarioId])).rows[0].id as string;
  if (registrarGasto) {
    const cuentaId = (await c.pool.query(
      `SELECT id FROM cuenta_financiera WHERE espacio_id=$1 AND activa ORDER BY creada_en LIMIT 1`, [espacioId])).rows[0].id;
    const categoriaId = (await c.pool.query(
      `SELECT id FROM categoria WHERE espacio_id=$1 AND nombre='Alimentación' AND tipo='GASTO'`, [espacioId])).rows[0].id;
    await c.http.post('/movimientos').set(bearer(token))
      .send({ espacioId, tipo: 'GASTO', monto: 1200, categoriaId, cuentaId, fechaOperacion: fechaHoyMexico() })
      .expect(201);
  }
  return { token, espacioId };
}

describe('Consejos de ahorro con IA', () => {
  it('pide registrar movimientos cuando no hay datos', async () => {
    const { token, espacioId } = await conGasto(false);
    const r = await c.http.get(`/consejos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(r.body).toEqual({ disponible: false, mensaje: expect.any(String) });
    expect(ia.recibidos).toHaveLength(0);
  });

  it('genera consejos con IA una sola vez al día y envía solo totales', async () => {
    const { token, espacioId } = await conGasto();
    const r = await c.http.get(`/consejos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({ disponible: true, origen: 'IA', modelo: 'modelo-de-prueba' });
    expect(r.body.consejos[0]).toMatchObject({ titulo: 'Cocina en casa', ahorroMensualEstimado: 250 });

    expect(ia.recibidos).toHaveLength(1);
    const enviado = JSON.stringify(ia.recibidos[0]);
    expect(enviado).not.toMatch(/@|correo|Ana|Pérez/);
    expect(ia.recibidos[0].gastoPorCategoria[0]).toMatchObject({ categoria: 'Alimentación', mesActual: 1200 });

    const otra = await c.http.get(`/consejos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(otra.body).toMatchObject({ origen: 'IA', consejos: r.body.consejos });
    expect(ia.recibidos).toHaveLength(1);
  });

  it('usa consejos por reglas cuando no hay clave de Gemini', async () => {
    ia.activo = false;
    const { token, espacioId } = await conGasto();
    const r = await c.http.get(`/consejos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({ disponible: true, origen: 'REGLAS', modelo: null });
    expect(r.body.consejos[0].titulo).toBe('Recorta 10 % en Alimentación');
    expect(r.body.aviso).toBeUndefined();
  });

  it('si Gemini falla responde con reglas y un aviso, y espera antes de reintentar', async () => {
    ia.fallar = true;
    const { token, espacioId } = await conGasto();
    const r = await c.http.get(`/consejos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({ origen: 'REGLAS', aviso: expect.any(String) });

    ia.fallar = false;
    const despues = await c.http.get(`/consejos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(despues.body.origen).toBe('REGLAS');
    expect(ia.recibidos).toHaveLength(1);
  });

  it('oculta los consejos a otro usuario y valida el espacio', async () => {
    const { espacioId } = await conGasto();
    const otro = await usuarioActivo(c);
    const r = await c.http.get(`/consejos?espacioId=${espacioId}`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(r.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
    await c.http.get('/consejos?espacioId=no-es-uuid').set(bearer(otro.verificacion.body.accessToken)).expect(400);
    await c.http.get(`/consejos?espacioId=${espacioId}`).expect(401);
  });
});
