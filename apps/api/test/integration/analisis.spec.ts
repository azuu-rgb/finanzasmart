import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

function fechaHace(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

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

const categoria = async (espacioId: string, nombre: string) => {
  const r = await c.pool.query(
    `SELECT id FROM categoria WHERE espacio_id=$1 AND nombre=$2 AND tipo='GASTO'`,
    [espacioId, nombre],
  );
  return r.rows[0].id as string;
};

const crearMovimiento = (token: string, body: Record<string, unknown>) =>
  c.http.post('/movimientos').set(bearer(token)).send(body).expect(201);

describe('P2-07 · Proyección de gastos futuros', () => {
  it('proyecta los próximos meses a partir del historial', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId, fechaOperacion: fechaHace(40) });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 500, categoriaId, cuentaId, fechaOperacion: fechaHace(10) });

    const r = await c.http.get(`/analisis/proyeccion?espacioId=${espacioId}&meses=3`)
      .set(bearer(token)).expect(200);

    expect(r.body.disponible).toBe(true);
    expect(r.body.proyeccion).toHaveLength(3);
    expect(r.body.promedioMensual).toBeGreaterThan(0);
    expect(r.body.historico.length).toBeGreaterThan(0);
    expect(typeof r.body.resumen).toBe('string');
    expect(r.body.proyeccion[0]).toHaveProperty('mes');
    expect(r.body.proyeccion[0]).toHaveProperty('gastoProyectado');
  });

  it('respeta el número de meses solicitado', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId, fechaOperacion: fechaHace(40) });
    const r = await c.http.get(`/analisis/proyeccion?espacioId=${espacioId}&meses=6`)
      .set(bearer(token)).expect(200);
    expect(r.body.proyeccion).toHaveLength(6);
  });

  it('avisa cuando no hay 30 días de historial', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId, fechaOperacion: fechaHace(0) });
    const r = await c.http.get(`/analisis/proyeccion?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({ disponible: false, diasFaltantes: 30 });
  });

  it('oculta la proyección a otro usuario', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);

    const r = await c.http.get(`/analisis/proyeccion?espacioId=${espacioId}`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(r.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });
});

describe('P2-08 · Recomendaciones inteligentes', () => {
  it('genera una recomendación cuando una categoría sube 20 % o más', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId, fechaOperacion: fechaHace(40) });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 500, categoriaId, cuentaId, fechaOperacion: fechaHace(10) });

    const r = await c.http.get(`/analisis/recomendaciones?espacioId=${espacioId}`)
      .set(bearer(token)).expect(200);
    expect(r.body.disponible).toBe(true);
    expect(r.body.recomendaciones).toHaveLength(1);
    expect(r.body.recomendaciones[0]).toMatchObject({
      tipo: 'REDUCCION_GASTO',
      severidad: 'AVISO',
      titulo: 'Reduce un 10 % tu gasto en Alimentación',
    });
    expect(r.body.recomendaciones[0].mensaje).toContain('25');
  });

  it('marca una subida de 50 % o más como crítica', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId, fechaOperacion: fechaHace(40) });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 200, categoriaId, cuentaId, fechaOperacion: fechaHace(10) });

    const r = await c.http.get(`/analisis/recomendaciones?espacioId=${espacioId}`)
      .set(bearer(token)).expect(200);
    expect(r.body.recomendaciones[0]).toMatchObject({ severidad: 'CRITICA' });
  });

  it('descarta una recomendación y no la vuelve a generar', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId, fechaOperacion: fechaHace(40) });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 500, categoriaId, cuentaId, fechaOperacion: fechaHace(10) });

    const antes = await c.http.get(`/analisis/recomendaciones?espacioId=${espacioId}`)
      .set(bearer(token)).expect(200);
    const id = antes.body.recomendaciones[0].id as string;

    const descartada = await c.http.patch(`/analisis/recomendaciones/${id}/descartar`)
      .set(bearer(token)).expect(200);
    expect(descartada.body).toMatchObject({ id, descartada: true });

    const despues = await c.http.get(`/analisis/recomendaciones?espacioId=${espacioId}`)
      .set(bearer(token)).expect(200);
    expect(despues.body.recomendaciones).toHaveLength(0);
  });

  it('avisa cuando no hay 30 días de historial', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId, fechaOperacion: fechaHace(0) });
    const r = await c.http.get(`/analisis/recomendaciones?espacioId=${espacioId}`)
      .set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({ disponible: false, diasFaltantes: 30, recomendaciones: [] });
  });

  it('no permite descartar recomendaciones de otro espacio', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = propietario.verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId, fechaOperacion: fechaHace(40) });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 500, categoriaId, cuentaId, fechaOperacion: fechaHace(10) });
    const r = await c.http.get(`/analisis/recomendaciones?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    const id = r.body.recomendaciones[0].id as string;

    const ajeno = await c.http.patch(`/analisis/recomendaciones/${id}/descartar`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(ajeno.body.codigo).toBe('RECOMENDACION_NO_ENCONTRADA');
  });
});
