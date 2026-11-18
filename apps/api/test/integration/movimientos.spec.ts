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

const cuenta = async (espacioId: string, saldoInicial?: number) => {
  const r = await c.pool.query(
    `UPDATE cuenta_financiera SET saldo_inicial = COALESCE($2, saldo_inicial)
      WHERE id = (SELECT id FROM cuenta_financiera WHERE espacio_id=$1 AND activa ORDER BY creada_en LIMIT 1)
      RETURNING id, moneda_codigo`,
    [espacioId, saldoInicial ?? null],
  );
  return r.rows[0] as { id: string; moneda_codigo: string };
};

const categoria = async (espacioId: string, nombre: string, tipo = 'GASTO') => {
  const r = await c.pool.query(
    `SELECT id FROM categoria WHERE espacio_id=$1 AND nombre=$2 AND tipo=$3`,
    [espacioId, nombre, tipo],
  );
  return r.rows[0].id as string;
};

describe('P2-01 · Registrar un gasto', () => {
  it('registra un gasto y descuenta el saldo de la cuenta', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 3000);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({
        espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
        fechaOperacion: '2026-11-16', descripcion: 'Supermercado', notas: 'Compra semanal',
      })
      .expect(201);

    expect(r.body).toMatchObject({
      tipo: 'GASTO',
      monto: 400,
      monedaCodigo: 'MXN',
      fechaOperacion: '2026-11-16',
      categoriaId,
      categoriaNombre: 'Alimentación',
      cuentaId: cuentaRow.id,
      cuentaNombre: 'Efectivo',
      version: 1,
      saldoCuenta: 2600,
    });
    expect(typeof r.body.monto).toBe('number');

    const enBd = await c.pool.query(
      `SELECT tipo, monto, cuenta_origen_id, cuenta_destino_id, version
         FROM movimiento WHERE id = $1`,
      [r.body.id],
    );
    expect(enBd.rows[0]).toMatchObject({
      tipo: 'GASTO', monto: '400.00', cuenta_origen_id: cuentaRow.id, cuenta_destino_id: null, version: 1,
    });
  });

  it('usa la fecha de hoy cuando no se envía fechaOperacion', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Transporte');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 50, categoriaId, cuentaId: cuentaRow.id })
      .expect(201);
    expect(r.body.fechaOperacion).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('rechaza un gasto sin categoría', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, cuentaId: cuentaRow.id })
      .expect(400);
    expect(r.body.codigo).toBe('DATOS_INVALIDOS');
  });

  it.each([0, -10, 'no-numérico'])('rechaza el monto %s', async (monto) => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto, categoriaId, cuentaId: cuentaRow.id })
      .expect(400);
    expect(r.body.mensaje).toBe('El monto debe ser mayor a cero');
  });

  it('rechaza más de dos decimales y el tope de 999999999999.99', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    const decimales = await c.http.post('/movimientos').set(bearer(token))
      .send({ espacioId, tipo: 'GASTO', monto: 1.001, categoriaId, cuentaId: cuentaRow.id }).expect(400);
    expect(decimales.body.mensaje).toBe('El monto debe tener máximo dos decimales');

    const excedido = await c.http.post('/movimientos').set(bearer(token))
      .send({ espacioId, tipo: 'GASTO', monto: 1000000000000, categoriaId, cuentaId: cuentaRow.id }).expect(400);
    expect(excedido.body.mensaje).toBe('El monto no puede exceder 999999999999.99');
  });

  it('rechaza una fecha de operación inválida', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-13-40' })
      .expect(400);
    expect(r.body.codigo).toBe('DATOS_INVALIDOS');
  });

  it('rechaza una categoría de ingreso para un gasto', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Salario', 'INGRESO');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id })
      .expect(422);
    expect(r.body.codigo).toBe('CATEGORIA_INVALIDA');
  });

  it('rechaza una cuenta de otro espacio', async () => {
    const propio = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propio.verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const cuentaAjena = await cuenta(await espacioPersonal(otro.verificacion.body.usuario.id));

    const r = await c.http.post('/movimientos').set(bearer(propio.verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaAjena.id })
      .expect(422);
    expect(r.body.codigo).toBe('CUENTA_INVALIDA');
  });

  it('oculta el espacio a otro usuario', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/movimientos').set(bearer(otro.verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id })
      .expect(404);
    expect(r.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });

  it('impide registrar a un LECTOR de una familia', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const lector = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    await c.pool.query(
      `UPDATE miembro_familia SET rol_codigo = 'LECTOR'
        WHERE usuario_id = $1
          AND familia_id = (SELECT familia_id FROM espacio_financiero WHERE id = $2)`,
      [lector.verificacion.body.usuario.id, espacioId],
    );

    const r = await c.http.post('/movimientos').set(bearer(lector.verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id })
      .expect(403);
    expect(r.body.codigo).toBe('SIN_PERMISO');
  });

  it('registra la auditoría del movimiento con el autor', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId: cuentaRow.id })
      .expect(201);

    const aud = await c.pool.query(
      `SELECT accion, usuario_id FROM auditoria WHERE entidad = 'movimiento' AND entidad_id = $1`,
      [r.body.id],
    );
    expect(aud.rows[0]).toMatchObject({ accion: 'CREAR', usuario_id: usuarioId });
  });
});

describe('P2-02 · Registrar un ingreso', () => {
  it('registra un ingreso y suma al saldo de la cuenta', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 1000);
    const categoriaId = await categoria(espacioId, 'Salario', 'INGRESO');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'INGRESO', monto: 5000, categoriaId, cuentaId: cuentaRow.id })
      .expect(201);

    expect(r.body).toMatchObject({ tipo: 'INGRESO', monto: 5000, saldoCuenta: 6000 });
    const enBd = await c.pool.query(
      `SELECT cuenta_origen_id, cuenta_destino_id FROM movimiento WHERE id = $1`,
      [r.body.id],
    );
    expect(enBd.rows[0]).toMatchObject({ cuenta_origen_id: null, cuenta_destino_id: cuentaRow.id });
  });
});
