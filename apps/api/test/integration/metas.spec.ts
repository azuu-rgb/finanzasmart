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

describe('P1-06 · Aportes a metas', () => {
  const crearMeta = async (token: string, espacioId: string, nombre: string, montoObjetivo = 10000) =>
    c.http.post('/metas').set(bearer(token))
      .send({ espacioId, nombre, montoObjetivo, fechaLimite: fechaMexico(30) }).expect(201);

  const insertarAporte = async (
    metaId: string, registradoPor: string, monto: number, fechaAporte = fechaMexico(),
  ) => c.pool.query(
    `INSERT INTO aporte_meta (meta_id, monto, fecha_aporte, registrado_por)
     VALUES ($1, $2, $3::date, $4)`,
    [metaId, monto, fechaAporte, registradoPor],
  );

  it('registra $2,500 y devuelve el progreso recalculado', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Laptop');

    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto: 2500, nota: 'Ahorro mensual' }).expect(201);

    expect(respuesta.body).toMatchObject({
      aporte: { monto: 2500, fechaAporte: fechaMexico(), nota: 'Ahorro mensual' },
      meta: { aportado: 2500, porcentaje: 25, restante: 7500, estado: 'ACTIVA' },
      lograda: false,
    });
    expect(respuesta.body.aporte.id).toBeTruthy();
  });

  it('marca como LOGRADA al completar el objetivo exacto', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Completa exacta');
    await insertarAporte(meta.body.id, usuarioId, 9500);

    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto: 500 }).expect(201);
    const estado = await c.pool.query('SELECT estado, lograda_en FROM meta_ahorro WHERE id = $1', [meta.body.id]);

    expect(respuesta.body).toMatchObject({
      lograda: true,
      meta: { aportado: 10000, porcentaje: 100, restante: 0, estado: 'LOGRADA' },
    });
    expect(estado.rows[0].estado).toBe('LOGRADA');
    expect(estado.rows[0].lograda_en).not.toBeNull();
  });

  it('acepta un aporte que supera el objetivo y limita el progreso a 100 %', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Completa excedida', 1000);
    await insertarAporte(meta.body.id, usuarioId, 500);

    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto: 700 }).expect(201);

    expect(respuesta.body).toMatchObject({
      lograda: true,
      meta: { aportado: 1200, porcentaje: 100, restante: 0, estado: 'LOGRADA' },
    });
  });

  it.each([0, -5, 'no-numérico', 1.234, 1000000000000])('rechaza monto %s sin insertar un aporte', async (monto) => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), `Monto inválido ${monto}`);

    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto }).expect(400);
    const aportes = await c.pool.query('SELECT count(*)::int AS total FROM aporte_meta WHERE meta_id = $1', [meta.body.id]);

    expect(respuesta.body.mensaje).toBe('El monto debe ser mayor a cero');
    expect(aportes.rows[0].total).toBe(0);
  });

  it('rechaza una fecha de aporte futura', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Fecha futura');

    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto: 100, fechaAporte: fechaMexico(1) }).expect(400);

    expect(respuesta.body.mensaje).toBe('La fecha del aporte no puede ser futura');
  });

  it('rechaza una fecha de aporte con formato inválido', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Fecha inválida');

    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto: 100, fechaAporte: '16/11/2026' }).expect(400);

    expect(respuesta.body.mensaje).toBe('La fecha del aporte no puede ser futura');
  });

  it('rechaza aportes a metas pausadas, canceladas o logradas', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const espacioId = await espacioPersonal(usuarioId);
    const pausada = await crearMeta(token, espacioId, 'Meta pausada');
    const cancelada = await crearMeta(token, espacioId, 'Meta cancelada');
    const lograda = await crearMeta(token, espacioId, 'Meta lograda');

    await c.http.patch(`/metas/${pausada.body.id}`).set(bearer(token)).send({ estado: 'PAUSADA' }).expect(200);
    await c.http.patch(`/metas/${cancelada.body.id}`).set(bearer(token)).send({ estado: 'CANCELADA' }).expect(200);
    await c.pool.query(
      `UPDATE meta_ahorro SET estado = 'LOGRADA', lograda_en = now() WHERE id = $1`,
      [lograda.body.id],
    );

    for (const meta of [pausada.body, cancelada.body, lograda.body]) {
      const respuesta = await c.http.post(`/metas/${meta.id}/aportes`).set(bearer(token))
        .send({ monto: 100 }).expect(409);
      expect(respuesta.body).toMatchObject({
        codigo: 'META_NO_ACTIVA',
        mensaje: 'Solo puedes aportar a metas activas',
      });
    }
  });

  it('consulta aportes recientes, excluye anulados y no los suma al progreso', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Detalle aportes');
    await insertarAporte(meta.body.id, usuarioId, 500, fechaMexico(-3));
    await insertarAporte(meta.body.id, usuarioId, 700, fechaMexico(-1));
    await c.pool.query(
      `INSERT INTO aporte_meta (meta_id, monto, fecha_aporte, registrado_por, anulado_en)
       VALUES ($1, 9000, $2::date, $3, now())`,
      [meta.body.id, fechaMexico(), usuarioId],
    );

    const respuesta = await c.http.get(`/metas/${meta.body.id}`).set(bearer(token)).expect(200);

    expect(respuesta.body).toMatchObject({ aportado: 1200, porcentaje: 12, restante: 8800 });
    expect(respuesta.body.aportes).toHaveLength(2);
    expect(respuesta.body.aportes.map((aporte: { monto: number }) => aporte.monto)).toEqual([700, 500]);
    expect(respuesta.body.aportes[0].fechaAporte).toBe(fechaMexico(-1));
  });

  it('oculta una meta ajena al consultar y al intentar aportar', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const usuarioId = propietario.verificacion.body.usuario.id as string;
    const meta = await crearMeta(
      propietario.verificacion.body.accessToken,
      await espacioPersonal(usuarioId),
      'Meta privada',
    );
    const tokenAjeno = otro.verificacion.body.accessToken as string;

    for (const respuesta of [
      await c.http.get(`/metas/${meta.body.id}`).set(bearer(tokenAjeno)).expect(404),
      await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(tokenAjeno))
        .send({ monto: 100 }).expect(404),
    ]) {
      expect(respuesta.body.codigo).toBe('META_NO_ENCONTRADA');
    }
  });

  it('permite aportar a ADMIN y EDITOR, pero solo consultar a LECTOR familiar', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiar = admin.verificacion.body.contexto.espacios.find((espacio: { tipo: string }) => espacio.tipo === 'FAMILIAR');
    const espacioId = familiar.id as string;
    const codigoFamilia = familiar.codigo_familia as string;
    const meta = await crearMeta(admin.verificacion.body.accessToken, espacioId, 'Meta familiar');
    await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(admin.verificacion.body.accessToken))
      .send({ monto: 100 }).expect(201);

    const editor = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia });
    const tokenEditor = editor.verificacion.body.accessToken as string;
    await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(tokenEditor))
      .send({ monto: 100 }).expect(201);

    const lector = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia });
    const lectorId = lector.verificacion.body.usuario.id as string;
    await c.pool.query(
      `UPDATE miembro_familia SET rol_codigo='LECTOR'
        WHERE familia_id=(SELECT familia_id FROM espacio_financiero WHERE id=$1) AND usuario_id=$2`,
      [espacioId, lectorId],
    );
    const tokenLector = lector.verificacion.body.accessToken as string;
    const detalle = await c.http.get(`/metas/${meta.body.id}`).set(bearer(tokenLector)).expect(200);
    expect(detalle.body.aportado).toBe(200);
    const respuesta = await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(tokenLector))
      .send({ monto: 100 }).expect(403);
    expect(respuesta.body.codigo).toBe('SIN_PERMISO');
  });

  it('genera reportes con filtros, integrantes y eventos paginados para miembros de solo lectura', async () => {
    const propietario = await usuarioActivo(c);
    const usuarioId = propietario.verificacion.body.usuario.id as string;
    const token = propietario.verificacion.body.accessToken as string;
    const espacioId = await espacioPersonal(usuarioId);
    const meta = await crearMeta(token, espacioId, 'Meta reporte');
    await insertarAporte(meta.body.id, usuarioId, 100, fechaMexico(-3));
    await insertarAporte(meta.body.id, usuarioId, 200, fechaMexico(-1));

    const consulta = (limite: number, extra = '') =>
      c.http.get(`/metas/reportes?espacioId=${espacioId}&limite=${limite}${extra}`)
        .set(bearer(token));
    const pagina = await consulta(1).expect(200);
    expect(pagina.body).toHaveLength(1);
    expect(pagina.body[0]).toMatchObject({
      meta: { id: meta.body.id, nombre: 'Meta reporte' },
      resumen: { totalAportado: 300, aportesRealizados: 2, promedioPorAporte: 150 },
      eventosTotal: 3,
    });
    expect(pagina.body[0].eventos).toHaveLength(1);
    expect(pagina.body[0].eventos[0].tipo).toBe('CREADA');

    const paginaCompleta = await consulta(20, `&metaId=${meta.body.id}`).expect(200);
    expect(paginaCompleta.body[0].eventos.map((evento: { tipo: string }) => evento.tipo))
      .toEqual(['CREADA', 'APORTE', 'APORTE']);
    expect(paginaCompleta.body[0].eventos[1]).toMatchObject({
      monto: 200, integrante: 'Ana Pérez López', acumuladoDespues: 300,
    });
    const filtrada = await consulta(20, `&desde=${fechaMexico(-2)}&hasta=${fechaMexico(-1)}`).expect(200);
    expect(filtrada.body[0].resumen).toMatchObject({ totalAportado: 200, aportesRealizados: 1 });
    expect(filtrada.body[0].eventos.some((evento: { tipo: string }) => evento.tipo === 'CREADA')).toBe(false);
    await c.http.get(`/metas/reportes?espacioId=${espacioId}&estado=LOGRADAS`)
      .set(bearer(token)).expect(200).then((respuesta) => expect(respuesta.body).toHaveLength(0));
    await c.http.get(`/metas/reportes?espacioId=${espacioId}&desde=2026-11-20&hasta=2026-11-18`)
      .set(bearer(token)).expect(400);
  });

  it('incluye en la bitácora la modificación del objetivo y el evento de meta lograda', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const espacioId = await espacioPersonal(usuarioId);
    const meta = await crearMeta(token, espacioId, 'Historial de cambios', 1000);
    await c.http.patch(`/metas/${meta.body.id}`).set(bearer(token))
      .send({ montoObjetivo: 100, fechaLimite: fechaMexico(45) }).expect(200);
    await c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token))
      .send({ monto: 100 }).expect(201);

    const respuesta = await c.http.get(`/metas/reportes?espacioId=${espacioId}&metaId=${meta.body.id}`)
      .set(bearer(token)).expect(200);
    const eventos = respuesta.body[0].eventos as { tipo: string; cambios: string[] }[];
    expect(eventos.some((evento) => evento.tipo === 'ACTUALIZADA'
      && evento.cambios.includes('monto_objetivo') && evento.cambios.includes('fecha_limite'))).toBe(true);
    expect(eventos.some((evento) => evento.tipo === 'LOGRADA')).toBe(true);
  });

  it('no permite consultar el reporte de un espacio ajeno y sí lo permite a un LECTOR familiar', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id as string);
    const meta = await crearMeta(propietario.verificacion.body.accessToken, espacioId, 'Reporte privado');
    const ajeno = await c.http.get(`/metas/reportes?espacioId=${espacioId}&metaId=${meta.body.id}`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(ajeno.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');

    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const espacioFamiliar = admin.verificacion.body.contexto.espacios
      .find((espacio: { tipo: string }) => espacio.tipo === 'FAMILIAR');
    const metaFamiliar = await crearMeta(admin.verificacion.body.accessToken, espacioFamiliar.id, 'Reporte familiar');
    const lector = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: espacioFamiliar.codigo_familia });
    await c.pool.query(
      `UPDATE miembro_familia SET rol_codigo='LECTOR'
        WHERE familia_id=(SELECT familia_id FROM espacio_financiero WHERE id=$1) AND usuario_id=$2`,
      [espacioFamiliar.id, lector.verificacion.body.usuario.id],
    );
    const reporte = await c.http.get(`/metas/reportes?espacioId=${espacioFamiliar.id}`)
      .set(bearer(lector.verificacion.body.accessToken)).expect(200);
    expect(reporte.body).toHaveLength(1);
    expect(reporte.body[0]).toMatchObject({
      meta: { id: metaFamiliar.body.id, nombre: 'Reporte familiar' },
      resumen: { totalAportado: 0, aportesRealizados: 0, promedioPorAporte: null },
    });
    expect(reporte.body[0].eventos.map((evento: { tipo: string }) => evento.tipo)).toEqual(['CREADA']);
  });

  it('serializa aportes simultáneos y marca la meta lograda una sola vez', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const token = verificacion.body.accessToken as string;
    const meta = await crearMeta(token, await espacioPersonal(usuarioId), 'Meta concurrente', 1000);

    const respuestas = await Promise.all([
      c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token)).send({ monto: 600 }),
      c.http.post(`/metas/${meta.body.id}/aportes`).set(bearer(token)).send({ monto: 600 }),
    ]);

    expect(respuestas.map((respuesta) => respuesta.status)).toEqual([201, 201]);
    const detalle = await c.http.get(`/metas/${meta.body.id}`).set(bearer(token)).expect(200);
    const estado = await c.pool.query(
      `SELECT estado, lograda_en FROM meta_ahorro WHERE id = $1`,
      [meta.body.id],
    );
    expect(detalle.body).toMatchObject({ aportado: 1200, porcentaje: 100, restante: 0, estado: 'LOGRADA' });
    expect(estado.rows[0].estado).toBe('LOGRADA');
    expect(estado.rows[0].lograda_en).not.toBeNull();
    expect(detalle.body.aportes).toHaveLength(2);
  });
});
