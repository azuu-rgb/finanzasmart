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

const crearMovimiento = (token: string, body: Record<string, unknown>) =>
  c.http.post('/movimientos').set(bearer(token)).send(body).expect(201);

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

  it('rechaza una fecha de operación futura', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/movimientos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2099-01-01' })
      .expect(400);
    expect(r.body.codigo).toBe('FECHA_INVALIDA');
    expect(r.body.mensaje).toBe('La fecha de operación no puede ser futura');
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

describe('P2-05 · Consultar y filtrar el historial', () => {
  it('lista los movimientos del espacio ordenados del más reciente al más antiguo', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const alimentacion = await categoria(espacioId, 'Alimentación');
    const transporte = await categoria(espacioId, 'Transporte');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId: alimentacion, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-10' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 200, categoriaId: transporte, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-15' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 300, categoriaId: alimentacion, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-12' });

    const r = await c.http.get(`/movimientos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(r.body.total).toBe(3);
    expect(r.body.pagina).toBe(1);
    expect(r.body.limite).toBe(20);
    expect(r.body.items.map((m: any) => m.fechaOperacion)).toEqual(['2026-11-15', '2026-11-12', '2026-11-10']);
    expect(r.body.items[0]).toMatchObject({ tipo: 'GASTO', monto: 200, categoriaNombre: 'Transporte', cuentaNombre: 'Efectivo' });
  });

  it('filtra por categoría, tipo, cuenta y rango de fechas', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const alimentacion = await categoria(espacioId, 'Alimentación');
    const transporte = await categoria(espacioId, 'Transporte');
    const salario = await categoria(espacioId, 'Salario', 'INGRESO');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId: alimentacion, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-05' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 200, categoriaId: transporte, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-10' });
    await crearMovimiento(token, { espacioId, tipo: 'INGRESO', monto: 5000, categoriaId: salario, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-12' });

    const porCategoria = await c.http.get(`/movimientos?espacioId=${espacioId}&categoria=${alimentacion}`).set(bearer(token)).expect(200);
    expect(porCategoria.body.total).toBe(1);
    expect(porCategoria.body.items[0].categoriaNombre).toBe('Alimentación');

    const porTipo = await c.http.get(`/movimientos?espacioId=${espacioId}&tipo=INGRESO`).set(bearer(token)).expect(200);
    expect(porTipo.body.total).toBe(1);
    expect(porTipo.body.items[0].tipo).toBe('INGRESO');

    const porCuenta = await c.http.get(`/movimientos?espacioId=${espacioId}&cuenta=${cuentaRow.id}`).set(bearer(token)).expect(200);
    expect(porCuenta.body.total).toBe(3);

    const porRango = await c.http.get(`/movimientos?espacioId=${espacioId}&desde=2026-11-06&hasta=2026-11-11`).set(bearer(token)).expect(200);
    expect(porRango.body.total).toBe(1);
    expect(porRango.body.items[0].monto).toBe(200);
  });

  it('pagina los resultados con pagina y limite', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-10' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 200, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-11' });
    await crearMovimiento(token, { espacioId, tipo: 'GASTO', monto: 300, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-12' });

    const p1 = await c.http.get(`/movimientos?espacioId=${espacioId}&limite=2&pagina=1`).set(bearer(token)).expect(200);
    expect(p1.body.total).toBe(3);
    expect(p1.body.items).toHaveLength(2);
    expect(p1.body.items.map((m: any) => m.monto)).toEqual([300, 200]);

    const p2 = await c.http.get(`/movimientos?espacioId=${espacioId}&limite=2&pagina=2`).set(bearer(token)).expect(200);
    expect(p2.body.pagina).toBe(2);
    expect(p2.body.items).toHaveLength(1);
    expect(p2.body.items[0].monto).toBe(100);
  });

  it('devuelve una lista vacía cuando no hay coincidencias', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.get(`/movimientos?espacioId=${espacioId}&categoria=${categoriaId}`)
      .set(bearer(verificacion.body.accessToken)).expect(200);
    expect(r.body).toMatchObject({ items: [], total: 0, pagina: 1, limite: 20 });
  });

  it('rechaza un rango de fechas invertido', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);

    const r = await c.http.get(`/movimientos?espacioId=${espacioId}&desde=2026-11-20&hasta=2026-11-01`)
      .set(bearer(verificacion.body.accessToken)).expect(400);
    expect(r.body.codigo).toBe('RANGO_FECHAS_INVALIDO');
  });

  it('oculta el historial a otro usuario', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);

    const r = await c.http.get(`/movimientos?espacioId=${espacioId}`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(r.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });

  it('limita al EDITOR a sus propios movimientos y permite al LECTOR ver todos', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    await crearMovimiento(admin.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-10',
    });
    await crearMovimiento(editor.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 200, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-11',
    });

    const comoEditor = await c.http.get(`/movimientos?espacioId=${espacioId}`)
      .set(bearer(editor.verificacion.body.accessToken)).expect(200);
    expect(comoEditor.body.total).toBe(1);
    expect(comoEditor.body.items[0].monto).toBe(200);

    await c.pool.query(
      `UPDATE miembro_familia SET rol_codigo = 'LECTOR'
        WHERE usuario_id = $1
          AND familia_id = (SELECT familia_id FROM espacio_financiero WHERE id = $2)`,
      [editor.verificacion.body.usuario.id, espacioId],
    );

    const comoLector = await c.http.get(`/movimientos?espacioId=${espacioId}`)
      .set(bearer(editor.verificacion.body.accessToken)).expect(200);
    expect(comoLector.body.total).toBe(2);
  });
});

describe('P2-03 · Editar un movimiento', () => {
  it('edita el monto, incrementa la versión y audita el cambio', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id, fechaOperacion: '2026-11-10',
    });

    const r = await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(token))
      .send({ version: 1, monto: 450 })
      .expect(200);

    expect(r.body).toMatchObject({ id: creado.body.id, monto: 450, version: 2 });
    const enBd = await c.pool.query(`SELECT monto, version FROM movimiento WHERE id=$1`, [creado.body.id]);
    expect(enBd.rows[0]).toMatchObject({ monto: '450.00', version: 2 });

    const aud = await c.pool.query(
      `SELECT accion FROM auditoria WHERE entidad='movimiento' AND entidad_id=$1 ORDER BY ocurrido_en DESC LIMIT 1`,
      [creado.body.id],
    );
    expect(aud.rows[0].accion).toBe('ACTUALIZAR');
  });

  it('rechaza una versión desactualizada con 409', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
    });
    await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(token))
      .send({ version: 1, monto: 450 }).expect(200);

    const r = await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(token))
      .send({ version: 1, monto: 500 }).expect(409);
    expect(r.body.codigo).toBe('CONFLICTO_VERSION');
  });

  it('rechaza una fecha futura al editar', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
    });

    const r = await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(token))
      .send({ version: 1, fechaOperacion: '2099-01-01' }).expect(400);
    expect(r.body.codigo).toBe('FECHA_INVALIDA');
    expect(r.body.mensaje).toBe('La fecha de operación no puede ser futura');
  });

  it('rechaza editar un movimiento ajeno sin permiso de edición total', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const creado = await crearMovimiento(admin.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId: cuentaRow.id,
    });

    const r = await c.http.patch(`/movimientos/${creado.body.id}`)
      .set(bearer(editor.verificacion.body.accessToken))
      .send({ version: 1, monto: 150 })
      .expect(403);
    expect(r.body.codigo).toBe('SIN_PERMISO');
  });

  it('rechaza una categoría de otro tipo', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const salario = await categoria(espacioId, 'Salario', 'INGRESO');
    const token = verificacion.body.accessToken as string;

    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
    });

    const r = await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(token))
      .send({ version: 1, categoriaId: salario }).expect(422);
    expect(r.body.codigo).toBe('CATEGORIA_INVALIDA');
  });

  it('rechaza una cuenta de otro espacio', async () => {
    const propio = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propio.verificacion.body.usuario.id);
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const cuentaAjena = await cuenta(await espacioPersonal(otro.verificacion.body.usuario.id));

    const creado = await crearMovimiento(propio.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
    });

    const r = await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(propio.verificacion.body.accessToken))
      .send({ version: 1, cuentaId: cuentaAjena.id }).expect(422);
    expect(r.body.codigo).toBe('CUENTA_INVALIDA');
  });

  it('rechaza un movimiento inexistente y una actualización sin campos', async () => {
    const { verificacion } = await usuarioActivo(c);
    const token = verificacion.body.accessToken as string;

    await c.http.patch('/movimientos/00000000-0000-0000-0000-000000000000').set(bearer(token))
      .send({ version: 1, monto: 100 }).expect(404);

    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
    });

    const r = await c.http.patch(`/movimientos/${creado.body.id}`).set(bearer(token))
      .send({ version: 1 }).expect(400);
    expect(r.body.codigo).toBe('DATOS_INVALIDOS');
  });
});

describe('P2-04 · Eliminar un movimiento', () => {
  it('da de baja lógica, recalcula el saldo y registra quién lo eliminó', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 1000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 400, categoriaId, cuentaId: cuentaRow.id,
    });
    expect(creado.body.saldoCuenta).toBe(600);

    const r = await c.http.delete(`/movimientos/${creado.body.id}`).set(bearer(token)).expect(200);
    expect(r.body).toMatchObject({ id: creado.body.id, eliminado: true });

    const historial = await c.http.get(`/movimientos?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(historial.body.total).toBe(0);

    const saldo = await c.pool.query(`SELECT saldo_actual FROM v_saldo_cuenta WHERE cuenta_id=$1`, [cuentaRow.id]);
    expect(Number(saldo.rows[0].saldo_actual)).toBe(1000);

    const enBd = await c.pool.query(`SELECT eliminado_en, eliminado_por FROM movimiento WHERE id=$1`, [creado.body.id]);
    expect(enBd.rows[0].eliminado_en).not.toBeNull();
    expect(enBd.rows[0].eliminado_por).toBe(usuarioId);
  });

  it('rechaza eliminar dos veces con 409', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const cuentaRow = await cuenta(espacioId, 1000);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;

    const creado = await crearMovimiento(token, {
      espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId: cuentaRow.id,
    });
    await c.http.delete(`/movimientos/${creado.body.id}`).set(bearer(token)).expect(200);
    const r = await c.http.delete(`/movimientos/${creado.body.id}`).set(bearer(token)).expect(409);
    expect(r.body.codigo).toBe('MOVIMIENTO_ELIMINADO');
  });

  it('rechaza eliminar un movimiento ajeno sin permiso', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const cuentaRow = await cuenta(espacioId, 10000);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const creado = await crearMovimiento(admin.verificacion.body.accessToken, {
      espacioId, tipo: 'GASTO', monto: 100, categoriaId, cuentaId: cuentaRow.id,
    });

    const r = await c.http.delete(`/movimientos/${creado.body.id}`)
      .set(bearer(editor.verificacion.body.accessToken)).expect(403);
    expect(r.body.codigo).toBe('SIN_PERMISO');
  });

  it('rechaza eliminar un movimiento inexistente', async () => {
    const { verificacion } = await usuarioActivo(c);
    const r = await c.http.delete('/movimientos/00000000-0000-0000-0000-000000000000')
      .set(bearer(verificacion.body.accessToken)).expect(404);
    expect(r.body.codigo).toBe('MOVIMIENTO_NO_ENCONTRADO');
  });
});
