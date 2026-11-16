import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const espacioPersonal = async (usuarioId: string) => {
  const r = await c.pool.query(`SELECT id FROM espacio_financiero WHERE tipo='PERSONAL' AND usuario_id=$1`, [usuarioId]);
  return r.rows[0].id as string;
};
const fechaMexico = (dias = 0) => {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const hoy = `${partes.find((p) => p.type === 'year')?.value}-${partes.find((p) => p.type === 'month')?.value}-${partes.find((p) => p.type === 'day')?.value}`;
  const fecha = new Date(`${hoy}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
};

describe('P1-05 · Metas de ahorro', () => {
  it('crea una meta y devuelve su progreso inicial', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const r = await c.http.post('/metas').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, nombre: 'Laptop', montoObjetivo: 10000, fechaLimite: fechaMexico(30) }).expect(201);

    expect(r.body).toMatchObject({
      nombre: 'Laptop', montoObjetivo: 10000, estado: 'ACTIVA',
      aportado: 0, porcentaje: 0, restante: 10000,
      fechaLimite: fechaMexico(30), monedaCodigo: 'MXN',
    });
    expect(typeof r.body.montoObjetivo).toBe('number');
    expect(typeof r.body.aportado).toBe('number');
  });

  it.each([0, -1, 'no-numérico'])('rechaza objetivo %s con el mensaje exacto', async (montoObjetivo) => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const r = await c.http.post('/metas').set(bearer(verificacion.body.accessToken))
      .send({ espacioId, nombre: 'Laptop', montoObjetivo, fechaLimite: fechaMexico(30) }).expect(400);
    expect(r.body.mensaje).toBe('El objetivo debe ser mayor a cero');
  });

  it('rechaza ayer y hoy como fecha límite, sin crear metas', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const token = verificacion.body.accessToken as string;

    for (const fechaLimite of [fechaMexico(-1), fechaMexico()]) {
      const r = await c.http.post('/metas').set(bearer(token))
        .send({ espacioId, nombre: `Meta ${fechaLimite}`, montoObjetivo: 1000, fechaLimite }).expect(400);
      expect(r.body.mensaje).toBe('La fecha límite debe ser futura');
    }
    const listado = await c.http.get(`/metas?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(listado.body).toHaveLength(0);
  });

  it('rechaza nombre duplicado sin distinguir mayúsculas', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const token = verificacion.body.accessToken as string;
    const fechaLimite = fechaMexico(30);
    await c.http.post('/metas').set(bearer(token))
      .send({ espacioId, nombre: 'Laptop', montoObjetivo: 10000, fechaLimite }).expect(201);

    const r = await c.http.post('/metas').set(bearer(token))
      .send({ espacioId, nombre: 'laptop', montoObjetivo: 12000, fechaLimite }).expect(409);
    expect(r.body).toMatchObject({ codigo: 'META_DUPLICADA', mensaje: 'Ya tienes una meta con ese nombre' });
  });

  it('lista progreso y refleja aportes insertados en la base', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    const token = verificacion.body.accessToken as string;
    const creada = await c.http.post('/metas').set(bearer(token))
      .send({ espacioId, nombre: 'Laptop', montoObjetivo: 10000, fechaLimite: fechaMexico(30) }).expect(201);

    const antes = await c.http.get(`/metas?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(antes.body[0]).toMatchObject({ aportado: 0, porcentaje: 0, restante: 10000 });

    await c.pool.query(
      `INSERT INTO aporte_meta (meta_id, monto, fecha_aporte, registrado_por)
       VALUES ($1, 2500, CURRENT_DATE, $2)`,
      [creada.body.id, usuarioId],
    );
    const despues = await c.http.get(`/metas?espacioId=${espacioId}`).set(bearer(token)).expect(200);
    expect(despues.body[0]).toMatchObject({ aportado: 2500, porcentaje: 25, restante: 7500 });
    expect(typeof despues.body[0].restante).toBe('number');
  });

  it('actualiza nombre y objetivo, cancela la meta y bloquea cambios posteriores', async () => {
    const { verificacion } = await usuarioActivo(c);
    const espacioId = await espacioPersonal(verificacion.body.usuario.id);
    const token = verificacion.body.accessToken as string;
    const creada = await c.http.post('/metas').set(bearer(token))
      .send({ espacioId, nombre: 'Laptop', montoObjetivo: 10000, fechaLimite: fechaMexico(30) }).expect(201);

    const actualizada = await c.http.patch(`/metas/${creada.body.id}`).set(bearer(token))
      .send({ nombre: 'Computadora', montoObjetivo: 12000 }).expect(200);
    expect(actualizada.body).toMatchObject({ nombre: 'Computadora', montoObjetivo: 12000, restante: 12000 });

    await c.http.patch(`/metas/${creada.body.id}`).set(bearer(token)).send({ estado: 'CANCELADA' }).expect(200);
    const cerrada = await c.http.patch(`/metas/${creada.body.id}`).set(bearer(token))
      .send({ nombre: 'Otro nombre' }).expect(409);
    expect(cerrada.body).toMatchObject({ codigo: 'META_CERRADA', mensaje: 'No se puede editar una meta cancelada o lograda' });
  });

  it('no permite leer ni editar metas en el espacio personal de otro usuario', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);
    const meta = await c.http.post('/metas').set(bearer(propietario.verificacion.body.accessToken))
      .send({ espacioId, nombre: 'Laptop', montoObjetivo: 10000, fechaLimite: fechaMexico(30) }).expect(201);
    const tokenAjeno = otro.verificacion.body.accessToken as string;

    const lista = await c.http.get(`/metas?espacioId=${espacioId}`).set(bearer(tokenAjeno)).expect(404);
    expect(lista.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
    const edicion = await c.http.patch(`/metas/${meta.body.id}`).set(bearer(tokenAjeno))
      .send({ nombre: 'Ajena' }).expect(404);
    expect(edicion.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });

  it('ADMIN y EDITOR pueden crear; LECTOR puede listar pero no crear', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const espacioFamiliar = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    const espacioId = espacioFamiliar.id as string;
    const codigoFamilia = espacioFamiliar.codigo_familia as string;
    const fechaLimite = fechaMexico(30);

    const metaAdmin = await c.http.post('/metas').set(bearer(admin.verificacion.body.accessToken))
      .send({ espacioId, nombre: 'Meta admin', montoObjetivo: 1000, fechaLimite }).expect(201);
    expect(metaAdmin.body.nombre).toBe('Meta admin');

    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia });
    const editorToken = editor.verificacion.body.accessToken as string;
    await c.http.post('/metas').set(bearer(editorToken))
      .send({ espacioId, nombre: 'Meta editor', montoObjetivo: 2000, fechaLimite }).expect(201);

    const lector = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia });
    const lectorId = lector.verificacion.body.usuario.id as string;
    await c.pool.query(
      `UPDATE miembro_familia SET rol_codigo='LECTOR'
        WHERE familia_id=(SELECT familia_id FROM espacio_financiero WHERE id=$1) AND usuario_id=$2`,
      [espacioId, lectorId],
    );
    const lectorToken = lector.verificacion.body.accessToken as string;
    const lista = await c.http.get(`/metas?espacioId=${espacioId}`).set(bearer(lectorToken)).expect(200);
    expect(lista.body.map((meta: { nombre: string }) => meta.nombre)).toEqual(['Meta admin', 'Meta editor']);
    const r = await c.http.post('/metas').set(bearer(lectorToken))
      .send({ espacioId, nombre: 'Meta lector', montoObjetivo: 3000, fechaLimite }).expect(403);
    expect(r.body.codigo).toBe('SIN_PERMISO');
  });
});
