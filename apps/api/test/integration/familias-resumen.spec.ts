import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const usuarioIdDe = (sesion: any) => sesion.verificacion.body.usuario.id as string;
const tokenDe = (sesion: any) => sesion.verificacion.body.accessToken as string;

const periodoActual = () => {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
};
const fechaHoy = () => {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
};

async function familiaIdDe(usuarioId: string): Promise<string> {
  const resultado = await c.pool.query(
    `SELECT familia_id FROM miembro_familia
      WHERE usuario_id = $1 AND estado = 'ACTIVO' AND rol_codigo = 'ADMIN'
      ORDER BY unido_en DESC LIMIT 1`,
    [usuarioId],
  );
  return resultado.rows[0].familia_id as string;
}

const espacioFamiliarDe = async (familiaId: string) => {
  const r = await c.pool.query(
    `SELECT id FROM espacio_financiero WHERE familia_id = $1 AND tipo = 'FAMILIAR'`,
    [familiaId],
  );
  return r.rows[0].id as string;
};

const cuenta = async (espacioId: string) => {
  const r = await c.pool.query(
    `SELECT id FROM cuenta_financiera WHERE espacio_id=$1 AND activa ORDER BY creada_en LIMIT 1`,
    [espacioId],
  );
  return r.rows[0].id as string;
};

const categoria = async (espacioId: string, nombre: string, tipo = 'GASTO') => {
  const r = await c.pool.query(
    `SELECT id FROM categoria WHERE espacio_id=$1 AND nombre=$2 AND tipo=$3`,
    [espacioId, nombre, tipo],
  );
  return r.rows[0].id as string;
};

const crearMovimiento = (token: string, body: Record<string, unknown>) =>
  c.http.post('/movimientos').set(bearer(token)).send(body).expect(201);

describe('P1-08 · Resumen familiar', () => {
  it('consolida saldo, ingresos, gastos, presupuestos y aportes del mes', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR', nombreFamilia: 'Rodríguez' });
    const usuarioId = usuarioIdDe(admin);
    const familiaId = await familiaIdDe(usuarioId);
    const espacioId = await espacioFamiliarDe(familiaId);
    const cuentaId = await cuenta(espacioId);
    const alimentacion = await categoria(espacioId, 'Alimentación');
    const transporte = await categoria(espacioId, 'Transporte');
    const salario = await categoria(espacioId, 'Salario', 'INGRESO');
    const token = tokenDe(admin);

    await crearMovimiento(token, { espacioId, tipo: 'INGRESO', monto: 2000, categoriaId: salario, cuentaId, fechaOperacion: fechaHoy() });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 500, categoriaId: alimentacion, cuentaId, fechaOperacion: fechaHoy() });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 300, categoriaId: transporte, cuentaId, fechaOperacion: fechaHoy() });

    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId: alimentacion, periodo: periodoActual(), limite: 1000 }).expect(201);

    const meta = await c.pool.query(
      `INSERT INTO meta_ahorro (espacio_id, nombre, monto_objetivo, moneda_codigo, creada_por)
       VALUES ($1, 'Fondo familiar', 10000, 'MXN', $2) RETURNING id`,
      [espacioId, usuarioId],
    );
    await c.pool.query(
      `INSERT INTO aporte_meta (meta_id, monto, fecha_aporte, registrado_por)
       VALUES ($1, 1000, $2, $3)`,
      [meta.rows[0].id, fechaHoy(), usuarioId],
    );

    const r = await c.http.get(`/familias/${familiaId}/resumen`).set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({
      mes: periodoActual(),
      monedaCodigo: 'MXN',
      nombre: 'Rodríguez',
      saldo: 1200,
      ingresos: 2000,
      gastos: 800,
      aportes: 1000,
    });
    expect(r.body.presupuestos).toEqual([
      {
        id: expect.any(String),
        categoriaId: alimentacion,
        categoriaNombre: 'Alimentación',
        limite: 1000,
        gastado: 500,
        porcentajeConsumo: 50,
      },
    ]);
    expect(r.body.porIntegrante).toHaveLength(1);
    expect(r.body.porIntegrante[0]).toMatchObject({ usuarioId, total: 800 });
  });

  it('devuelve un resumen vacío para una familia sin movimientos', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiaId = await familiaIdDe(usuarioIdDe(admin));

    const r = await c.http.get(`/familias/${familiaId}/resumen`)
      .set(bearer(tokenDe(admin))).expect(200);
    expect(r.body).toMatchObject({
      saldo: 0,
      ingresos: 0,
      gastos: 0,
      aportes: 0,
      presupuestos: [],
      porIntegrante: [],
    });
  });

  it('restringe el resumen a los integrantes de la familia', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const ajeno = await usuarioActivo(c);

    const r = await c.http.get(`/familias/${familiaId}/resumen`)
      .set(bearer(tokenDe(ajeno))).expect(404);
    expect(r.body.codigo).toBe('FAMILIA_NO_ENCONTRADA');
  });
});
