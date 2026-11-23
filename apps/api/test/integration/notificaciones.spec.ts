import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const periodoActual = () => {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
};
const fechaHoy = () => {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
};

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

describe('P1-04 · Alerta de presupuesto', () => {
  it('genera la alerta UMBRAL y su notificación al cruzar el umbral', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: periodoActual(), limite: 1000 }).expect(201);
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 920, categoriaId, cuentaId, fechaOperacion: fechaHoy() });

    const r = await c.http.get('/notificaciones').set(bearer(token)).expect(200);
    expect(r.body.noLeidas).toBe(1);
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0]).toMatchObject({
      tipo: 'ALERTA_PRESUPUESTO', titulo: 'Presupuesto cerca del límite',
    });

    const alertas = await c.pool.query(
      `SELECT nivel, porcentaje_consumo FROM alerta_presupuesto
        WHERE presupuesto_id IN (SELECT id FROM presupuesto WHERE espacio_id=$1)`,
      [espacioId],
    );
    expect(alertas.rows[0]).toMatchObject({ nivel: 'UMBRAL' });
    expect(Number(alertas.rows[0].porcentaje_consumo)).toBe(92);
  });

  it('genera EXCEDIDO al superar el 100 % y no lo duplica', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: periodoActual(), limite: 1000 }).expect(201);
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 920, categoriaId, cuentaId, fechaOperacion: fechaHoy() });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId, fechaOperacion: fechaHoy() });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 50, categoriaId, cuentaId, fechaOperacion: fechaHoy() });

    const r = await c.http.get('/notificaciones').set(bearer(token)).expect(200);
    expect(r.body.noLeidas).toBe(2);
    expect(r.body.items).toHaveLength(2);
    expect(r.body.items.map((n: any) => n.titulo).sort()).toEqual([
      'Presupuesto cerca del límite', 'Presupuesto excedido',
    ]);
  });

  it('no duplica la alerta UMBRAL con gastos intermedios bajo el 100 %', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: periodoActual(), limite: 1000 }).expect(201);
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 950, categoriaId, cuentaId, fechaOperacion: fechaHoy() });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 20, categoriaId, cuentaId, fechaOperacion: fechaHoy() });

    const r = await c.http.get('/notificaciones').set(bearer(token)).expect(200);
    expect(r.body.noLeidas).toBe(1);
    expect(r.body.items).toHaveLength(1);
  });

  it('notifica a todos los integrantes de la familia', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    await c.http.post('/presupuestos').set(bearer(admin.verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: periodoActual(), limite: 1000 }).expect(201);
    await crearMovimiento(admin.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 950, categoriaId, cuentaId, fechaOperacion: fechaHoy(),
    });

    const adminNotif = await c.http.get('/notificaciones')
      .set(bearer(admin.verificacion.body.accessToken)).expect(200);
    expect(adminNotif.body.noLeidas).toBe(1);
    const editorNotif = await c.http.get('/notificaciones')
      .set(bearer(editor.verificacion.body.accessToken)).expect(200);
    expect(editorNotif.body.noLeidas).toBe(1);
  });

  it('marca una notificación como leída', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: periodoActual(), limite: 1000 }).expect(201);
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 950, categoriaId, cuentaId, fechaOperacion: fechaHoy() });

    const antes = await c.http.get('/notificaciones').set(bearer(token)).expect(200);
    const id = antes.body.items[0].id as string;

    const marcada = await c.http.patch(`/notificaciones/${id}/leida`).set(bearer(token)).expect(200);
    expect(marcada.body).toMatchObject({ id, leida: true });

    const despues = await c.http.get('/notificaciones').set(bearer(token)).expect(200);
    expect(despues.body.noLeidas).toBe(0);
    expect(despues.body.items[0].leida).toBe(true);
  });

  it('no permite marcar como leída una notificación ajena', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);
    const cuentaId = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = propietario.verificacion.body.accessToken as string;

    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: periodoActual(), limite: 1000 }).expect(201);
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 950, categoriaId, cuentaId, fechaOperacion: fechaHoy() });

    const r = await c.http.get('/notificaciones').set(bearer(token)).expect(200);
    const id = r.body.items[0].id as string;

    const ajeno = await c.http.patch(`/notificaciones/${id}/leida`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(ajeno.body.codigo).toBe('NOTIFICACION_NO_ENCONTRADA');
  });
});
