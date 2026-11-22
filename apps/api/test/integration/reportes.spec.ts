import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const espacioPersonal = async (usuarioId: string) => {
  const r = await c.pool.query(
    `SELECT id FROM espacio_financiero WHERE tipo='PERSONAL' AND usuario_id=$1`,
    [usuarioId],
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

describe('P2-06 · Reportes por categoría', () => {
  it('agrupa los gastos del periodo por categoría con porcentajes', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const alimentacion = await categoria(espacioId, 'Alimentación');
    const transporte = await categoria(espacioId, 'Transporte');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 300, categoriaId: alimentacion, cuentaId, fechaOperacion: '2026-11-05' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId: alimentacion, cuentaId, fechaOperacion: '2026-11-10' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId: transporte, cuentaId, fechaOperacion: '2026-11-15' });

    const r = await c.http.get(`/reportes/categorias?espacioId=${espacioId}&desde=2026-11-01&hasta=2026-11-30`)
      .set(bearer(token)).expect(200);

    expect(r.body).toMatchObject({ tipo: 'GASTO', total: 500, desde: '2026-11-01', hasta: '2026-11-30' });
    expect(r.body.categorias).toEqual([
      { categoriaId: alimentacion, categoriaNombre: 'Alimentación', total: 400, porcentaje: 80 },
      { categoriaId: transporte, categoriaNombre: 'Transporte', total: 100, porcentaje: 20 },
    ]);
  });

  it('filtra por tipo INGRESO y excluye movimientos eliminados', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const alimentacion = await categoria(espacioId, 'Alimentación');
    const salario = await categoria(espacioId, 'Salario', 'INGRESO');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId: alimentacion, cuentaId, fechaOperacion: '2026-11-05' });
    await crearMovimiento(token, { espacioId, tipo: 'INGRESO', monto: 5000, categoriaId: salario, cuentaId, fechaOperacion: '2026-11-06' });
    const eliminado = await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 900, categoriaId: alimentacion, cuentaId, fechaOperacion: '2026-11-07' });
    await c.http.delete(`/movimientos/${eliminado.body.id}`).set(bearer(token)).expect(200);

    const gastos = await c.http.get(`/reportes/categorias?espacioId=${espacioId}&desde=2026-11-01&hasta=2026-11-30`)
      .set(bearer(token)).expect(200);
    expect(gastos.body.total).toBe(100);

    const ingresos = await c.http.get(`/reportes/categorias?espacioId=${espacioId}&desde=2026-11-01&hasta=2026-11-30&tipo=INGRESO`)
      .set(bearer(token)).expect(200);
    expect(ingresos.body).toMatchObject({ tipo: 'INGRESO', total: 5000 });
    expect(ingresos.body.categorias[0]).toMatchObject({ categoriaNombre: 'Salario', total: 5000, porcentaje: 100 });
  });

  it('devuelve un reporte vacío cuando no hay datos', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);

    const r = await c.http.get(`/reportes/categorias?espacioId=${espacioId}&desde=2026-01-01&hasta=2026-01-31`)
      .set(bearer(verificacion.body.accessToken)).expect(200);
    expect(r.body).toMatchObject({ total: 0, categorias: [] });
  });

  it('rechaza un rango de fechas invertido', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);

    const r = await c.http.get(`/reportes/categorias?espacioId=${espacioId}&desde=2026-11-30&hasta=2026-11-01`)
      .set(bearer(verificacion.body.accessToken)).expect(400);
    expect(r.body.codigo).toBe('RANGO_FECHAS_INVALIDO');
  });

  it('oculta el reporte a otro usuario', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);

    const r = await c.http.get(`/reportes/categorias?espacioId=${espacioId}`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(r.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });

  it('exporta el CSV con los mismos datos del reporte', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const alimentacion = await categoria(espacioId, 'Alimentación');
    const transporte = await categoria(espacioId, 'Transporte');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 400, categoriaId: alimentacion, cuentaId, fechaOperacion: '2026-11-05' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId: transporte, cuentaId, fechaOperacion: '2026-11-10' });

    const r = await c.http.post('/reportes/exportar').set(bearer(token))
      .send({ espacioId, desde: '2026-11-01', hasta: '2026-11-30', tipo: 'GASTO' })
      .expect(201);

    expect(r.body.nombreArchivo).toBe('reporte-gasto-2026-11-01-2026-11-30.csv');
    expect(r.body.contenido).toContain('Categoría,Total,Porcentaje');
    expect(r.body.contenido).toContain('"Alimentación",400.00,80.00');
    expect(r.body.contenido).toContain('"Transporte",100.00,20.00');
    expect(r.body.contenido).toContain('"Total",500.00,100.00');
  });

  it('limita al EDITOR a sus propios movimientos y permite al LECTOR ver todo', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    await crearMovimiento(admin.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId, fechaOperacion: '2026-11-05',
    });
    await crearMovimiento(editor.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 200, categoriaId, cuentaId, fechaOperacion: '2026-11-06',
    });

    const comoEditor = await c.http.get(`/reportes/categorias?espacioId=${espacioId}`)
      .set(bearer(editor.verificacion.body.accessToken)).expect(200);
    expect(comoEditor.body.total).toBe(200);

    await c.pool.query(
      `UPDATE miembro_familia SET rol_codigo = 'LECTOR'
        WHERE usuario_id = $1
          AND familia_id = (SELECT familia_id FROM espacio_financiero WHERE id = $2)`,
      [editor.verificacion.body.usuario.id, espacioId],
    );

    const comoLector = await c.http.get(`/reportes/categorias?espacioId=${espacioId}`)
      .set(bearer(editor.verificacion.body.accessToken)).expect(200);
    expect(comoLector.body.total).toBe(300);
  });
});
