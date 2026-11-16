import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const espacioPersonal = async (usuarioId: string) => {
  const r = await c.pool.query(`SELECT id FROM espacio_financiero WHERE tipo='PERSONAL' AND usuario_id=$1`, [usuarioId]);
  return r.rows[0].id as string;
};
const categoria = async (espacioId: string, nombre: string, tipo = 'GASTO') => {
  const r = await c.pool.query(
    `SELECT id FROM categoria WHERE espacio_id=$1 AND nombre=$2 AND tipo=$3`,
    [espacioId, nombre, tipo],
  );
  return r.rows[0].id as string;
};

describe('P1-03 · Presupuestos mensuales', () => {
  it('crea un presupuesto mensual con consumo inicial en cero', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/presupuestos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 2000 }).expect(201);

    expect(r.body).toMatchObject({
      categoriaId, categoriaNombre: 'Alimentación', periodo: '2026-11',
      limite: 2000, umbralAlertaPct: 90, gastado: 0, porcentajeConsumo: 0, activo: true,
    });
    expect(typeof r.body.limite).toBe('number');
  });

  it('rechaza un presupuesto duplicado activo para la misma categoría y mes', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const body = { espacioId, categoriaId, periodo: '2026-11', limite: 2000 };
    await c.http.post('/presupuestos').set(bearer(verificacion.body.accessToken)).send(body).expect(201);

    const r = await c.http.post('/presupuestos').set(bearer(verificacion.body.accessToken)).send(body).expect(409);
    expect(r.body).toMatchObject({
      codigo: 'PRESUPUESTO_DUPLICADO',
      mensaje: 'Ya existe un presupuesto para esa categoría y mes',
    });
  });

  it.each([0, -1, 'no-numérico'])('rechaza límite %s con el mensaje de negocio indicado', async (limite) => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');

    const r = await c.http.post('/presupuestos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite }).expect(400);
    expect(r.body.mensaje).toBe('El límite debe ser mayor a cero');
  });

  it('aplica el máximo de dos decimales y el tope de 999999999999.99', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;
    const body = { espacioId, categoriaId, periodo: '2026-11' };

    const decimales = await c.http.post('/presupuestos').set(bearer(token))
      .send({ ...body, limite: 1.001 }).expect(400);
    expect(decimales.body.mensaje).toBe('El límite debe tener máximo dos decimales');
    const excedido = await c.http.post('/presupuestos').set(bearer(token))
      .send({ ...body, limite: 1000000000000 }).expect(400);
    expect(excedido.body.mensaje).toBe('El límite no puede exceder 999999999999.99');

    const maximo = await c.http.post('/presupuestos').set(bearer(token))
      .send({ ...body, limite: 999999999999.99 }).expect(201);
    expect(maximo.body.limite).toBe(999999999999.99);
  });

  it('lista consumo desde la vista y refleja movimientos del mes', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;
    await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 2000 }).expect(201);

    const antes = await c.http.get(`/presupuestos?espacioId=${espacioId}&periodo=2026-11`)
      .set(bearer(token)).expect(200);
    expect(antes.body[0]).toMatchObject({ gastado: 0, porcentajeConsumo: 0 });

    const cuenta = await c.pool.query(
      `SELECT id, moneda_codigo FROM cuenta_financiera WHERE espacio_id=$1 AND activa ORDER BY creada_en LIMIT 1`,
      [espacioId],
    );
    await c.pool.query(
      `INSERT INTO movimiento (espacio_id, tipo, monto, moneda_codigo, fecha_operacion, categoria_id, cuenta_origen_id, registrado_por)
       VALUES ($1, 'GASTO', 500, $2, '2026-11-15', $3, $4, $5)`,
      [espacioId, cuenta.rows[0].moneda_codigo, categoriaId, cuenta.rows[0].id, usuarioId],
    );

    const despues = await c.http.get(`/presupuestos?espacioId=${espacioId}&periodo=2026-11`)
      .set(bearer(token)).expect(200);
    expect(despues.body[0]).toMatchObject({ gastado: 500, porcentajeConsumo: 25 });
    expect(typeof despues.body[0].gastado).toBe('number');
    expect(typeof despues.body[0].porcentajeConsumo).toBe('number');
  });

  it('actualiza el límite y rechaza uno inválido', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;
    const creado = await c.http.post('/presupuestos').set(bearer(token))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 2000 }).expect(201);

    const actualizado = await c.http.patch(`/presupuestos/${creado.body.id}`).set(bearer(token))
      .send({ limite: 1500 }).expect(200);
    expect(actualizado.body.limite).toBe(1500);

    const invalido = await c.http.patch(`/presupuestos/${creado.body.id}`).set(bearer(token))
      .send({ limite: 0 }).expect(400);
    expect(invalido.body.mensaje).toBe('El límite debe ser mayor a cero');
  });

  it('siembra nueve categorías de gasto para el espacio personal de un usuario nuevo', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const r = await c.pool.query(
      `SELECT count(*)::int AS cantidad FROM categoria
        WHERE espacio_id=$1 AND tipo='GASTO' AND es_predeterminada`,
      [espacioId],
    );
    expect(r.rows[0].cantidad).toBe(9);
  });

  it('expone solamente las categorías activas del espacio solicitado', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const r = await c.http.get(`/categorias?espacioId=${espacioId}&tipo=GASTO`)
      .set(bearer(verificacion.body.accessToken)).expect(200);

    expect(r.body).toHaveLength(9);
    expect(r.body.every((item: { tipo: string }) => item.tipo === 'GASTO')).toBe(true);
    expect(r.body.map((item: { nombre: string }) => item.nombre)).toContain('Alimentación');
  });

  it('oculta el espacio y los presupuestos a otro usuario, incluso al modificar por id', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const creado = await c.http.post('/presupuestos').set(bearer(propietario.verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 2000 }).expect(201);
    const tokenAjeno = otro.verificacion.body.accessToken;

    await c.http.get(`/presupuestos?espacioId=${espacioId}&periodo=2026-11`)
      .set(bearer(tokenAjeno)).expect(404);
    await c.http.patch(`/presupuestos/${creado.body.id}`).set(bearer(tokenAjeno))
      .send({ limite: 1000 }).expect(404);
  });

  it('permite listar al EDITOR de una familia, pero no crear presupuestos', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: familiar.codigo_familia });
    const espacioId = familiar.id as string;
    const categoriaId = await categoria(espacioId, 'Alimentación');
    await c.http.post('/presupuestos').set(bearer(admin.verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 2000 }).expect(201);

    const listado = await c.http.get(`/presupuestos?espacioId=${espacioId}&periodo=2026-11`)
      .set(bearer(editor.verificacion.body.accessToken)).expect(200);
    expect(listado.body).toHaveLength(1);
    const r = await c.http.post('/presupuestos').set(bearer(editor.verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 1000 }).expect(403);
    expect(r.body.codigo).toBe('SIN_PERMISO');
  });

  it('rechaza una categoría de ingreso para un presupuesto', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Salario', 'INGRESO');

    const r = await c.http.post('/presupuestos').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, categoriaId, periodo: '2026-11', limite: 2000 }).expect(422);
    expect(r.body.codigo).toBe('CATEGORIA_INVALIDA');
  });

  it('convierte una carrera de creación duplicada en PRESUPUESTO_DUPLICADO', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const categoriaId = await categoria(espacioId, 'Alimentación');
    const token = verificacion.body.accessToken as string;
    const body = { espacioId, categoriaId, periodo: '2026-11', limite: 2000 };
    const respuestas = await Promise.all([
      c.http.post('/presupuestos').set(bearer(token)).send(body),
      c.http.post('/presupuestos').set(bearer(token)).send(body),
    ]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    const conflicto = respuestas.find((r) => r.status === 409);
    expect(conflicto?.body.codigo).toBe('PRESUPUESTO_DUPLICADO');
  });
});
