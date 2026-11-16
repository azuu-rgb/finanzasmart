import { createHash } from 'crypto';
import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const usuarioIdDe = (sesion: any) => sesion.verificacion.body.usuario.id as string;
const tokenDe = (sesion: any) => sesion.verificacion.body.accessToken as string;

async function familiaIdDe(usuarioId: string): Promise<string> {
  const resultado = await c.pool.query(
    `SELECT familia_id FROM miembro_familia
      WHERE usuario_id = $1 AND estado = 'ACTIVO' AND rol_codigo = 'ADMIN'
      ORDER BY unido_en DESC LIMIT 1`,
    [usuarioId],
  );
  return resultado.rows[0].familia_id as string;
}

async function crearInvitacion(
  tokenAdmin: string,
  familiaId: string,
  correo: string,
  rol: 'EDITOR' | 'LECTOR' = 'EDITOR',
) {
  return c.http.post(`/familias/${familiaId}/invitaciones`).set(bearer(tokenAdmin))
    .send({ correo, rol }).expect(201);
}

function tokenDelCorreo(correo: string): string {
  const enlace = c.mail.ultimaInvitacion(correo)?.enlace;
  expect(enlace).toBeTruthy();
  return new URL(enlace as string).pathname.split('/').at(-1) as string;
}

describe('P1-07 · Familias e invitaciones', () => {
  it('invita y agrega al miembro con el rol indicado', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR', nombreFamilia: 'Rodríguez' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const invitacion = await crearInvitacion(tokenDe(admin), familiaId, invitado.datos.correo, 'EDITOR');

    expect(invitacion.body).toMatchObject({ correo: invitado.datos.correo, rol: 'EDITOR' });
    expect(invitacion.body).not.toHaveProperty('token');
    const correo = c.mail.ultimaInvitacion(invitado.datos.correo as string);
    expect(correo).toMatchObject({ para: invitado.datos.correo, familia: 'Rodríguez', rol: 'EDITOR' });
    expect(correo?.enlace).toMatch(/^http:\/\/localhost:8080\/invitaciones\/[A-Za-z0-9_-]+$/);
    const expiracion = new Date(invitacion.body.expiraEn).getTime() - Date.now();
    expect(expiracion).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
    expect(expiracion).toBeLessThanOrEqual(7 * 24 * 60 * 60 * 1000);

    const token = tokenDelCorreo(invitado.datos.correo as string);
    const hash = createHash('sha256').update(token).digest('hex');
    const guardado = await c.pool.query('SELECT token_hash FROM invitacion_familia WHERE id = $1', [invitacion.body.id]);
    expect(guardado.rows[0].token_hash).toBe(hash);
    expect(guardado.rows[0].token_hash).not.toBe(token);

    const publica = await c.http.get(`/invitaciones/${token}`).expect(200);
    expect(publica.body).toMatchObject({
      familia: 'Rodríguez',
      rol: 'EDITOR',
      correoEnmascarado: 'a***@correo.mx',
      estado: 'PENDIENTE',
    });
    expect(publica.body).not.toHaveProperty('id');
    expect(publica.body.correoEnmascarado).not.toContain(invitado.datos.correo);

    const aceptada = await c.http.post(`/invitaciones/${token}/aceptar`).set(bearer(tokenDe(invitado))).expect(200);
    expect(aceptada.body).toEqual({ familiaId, familia: 'Rodríguez', rol: 'EDITOR' });
    const miembro = await c.pool.query(
      `SELECT rol_codigo, estado FROM miembro_familia WHERE familia_id = $1 AND usuario_id = $2`,
      [familiaId, usuarioIdDe(invitado)],
    );
    const estado = await c.pool.query('SELECT estado FROM invitacion_familia WHERE id = $1', [invitacion.body.id]);
    expect(miembro.rows[0]).toEqual({ rol_codigo: 'EDITOR', estado: 'ACTIVO' });
    expect(estado.rows[0].estado).toBe('ACEPTADA');
    await c.http.post(`/invitaciones/${token}/aceptar`).set(bearer(tokenDe(invitado)))
      .expect(409).expect(({ body }) => expect(body.codigo).toBe('INVITACION_NO_VIGENTE'));
  });

  it('expira la invitación vencida al consultarla y no agrega al invitado', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const invitacion = await crearInvitacion(tokenDe(admin), familiaId, invitado.datos.correo);
    const token = tokenDelCorreo(invitado.datos.correo as string);
    await c.pool.query(
      `UPDATE invitacion_familia
          SET creada_en = now() - interval '8 days', expira_en = now() - interval '1 day'
        WHERE id = $1`,
      [invitacion.body.id],
    );

    const publica = await c.http.get(`/invitaciones/${token}`).expect(200);
    expect(publica.body.estado).toBe('EXPIRADA');
    const aceptar = await c.http.post(`/invitaciones/${token}/aceptar`).set(bearer(tokenDe(invitado))).expect(410);
    expect(aceptar.body).toMatchObject({ codigo: 'INVITACION_EXPIRADA', mensaje: 'La invitación expiró' });
    const miembro = await c.pool.query(
      'SELECT 1 FROM miembro_familia WHERE familia_id = $1 AND usuario_id = $2',
      [familiaId, usuarioIdDe(invitado)],
    );
    expect(miembro.rowCount).toBe(0);
  });

  it('rechaza invitar a EDITOR, LECTOR y no miembro sin el permiso requerido', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const lector = await usuarioActivo(c);
    const invitacionLector = await crearInvitacion(tokenDe(admin), familiaId, lector.datos.correo, 'LECTOR');
    await c.http.post(`/invitaciones/${tokenDelCorreo(lector.datos.correo as string)}/aceptar`)
      .set(bearer(tokenDe(lector))).expect(200);

    const editor = await usuarioActivo(c);
    const invitacionEditor = await crearInvitacion(tokenDe(admin), familiaId, editor.datos.correo, 'EDITOR');
    await c.http.post(`/invitaciones/${tokenDelCorreo(editor.datos.correo as string)}/aceptar`)
      .set(bearer(tokenDe(editor))).expect(200);
    expect(invitacionLector.body.rol).toBe('LECTOR');
    expect(invitacionEditor.body.rol).toBe('EDITOR');

    for (const miembro of [lector, editor]) {
      const resultado = await c.http.post(`/familias/${familiaId}/invitaciones`)
        .set(bearer(tokenDe(miembro))).send({ correo: 'nuevo@correo.mx', rol: 'EDITOR' }).expect(403);
      expect(resultado.body.codigo).toBe('SIN_PERMISO');
    }

    const noMiembro = await usuarioActivo(c);
    const resultado = await c.http.post(`/familias/${familiaId}/invitaciones`)
      .set(bearer(tokenDe(noMiembro))).send({ correo: 'nuevo@correo.mx', rol: 'EDITOR' }).expect(404);
    expect(resultado.body.codigo).toBe('FAMILIA_NO_ENCONTRADA');
  });

  it('impide aceptar con otro correo y conserva invitación y membresía sin cambios', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const invitado = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const invitacion = await crearInvitacion(tokenDe(admin), familiaId, invitado.datos.correo);
    const token = tokenDelCorreo(invitado.datos.correo as string);

    const respuesta = await c.http.post(`/invitaciones/${token}/aceptar`).set(bearer(tokenDe(otro))).expect(403);
    expect(respuesta.body.codigo).toBe('INVITACION_OTRO_CORREO');
    const row = await c.pool.query('SELECT estado FROM invitacion_familia WHERE id = $1', [invitacion.body.id]);
    const miembro = await c.pool.query(
      'SELECT 1 FROM miembro_familia WHERE familia_id = $1 AND usuario_id = $2',
      [familiaId, usuarioIdDe(otro)],
    );
    expect(row.rows[0].estado).toBe('PENDIENTE');
    expect(miembro.rowCount).toBe(0);
  });

  it('reactiva un miembro removido al aceptar una nueva invitación', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    await c.pool.query(
      `INSERT INTO miembro_familia (familia_id, usuario_id, rol_codigo, estado, removido_en)
       VALUES ($1, $2, 'LECTOR', 'REMOVIDO', now())`,
      [familiaId, usuarioIdDe(invitado)],
    );
    await crearInvitacion(tokenDe(admin), familiaId, invitado.datos.correo, 'EDITOR');

    await c.http.post(`/invitaciones/${tokenDelCorreo(invitado.datos.correo as string)}/aceptar`)
      .set(bearer(tokenDe(invitado))).expect(200);
    const miembro = await c.pool.query(
      `SELECT rol_codigo, estado, removido_en FROM miembro_familia
        WHERE familia_id = $1 AND usuario_id = $2`,
      [familiaId, usuarioIdDe(invitado)],
    );
    expect(miembro.rows[0]).toMatchObject({ rol_codigo: 'EDITOR', estado: 'ACTIVO', removido_en: null });
  });

  it('rechaza reutilizar invitaciones aceptadas y canceladas', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const aceptado = await usuarioActivo(c);
    const cancelado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const primera = await crearInvitacion(tokenDe(admin), familiaId, aceptado.datos.correo);
    const tokenAceptado = tokenDelCorreo(aceptado.datos.correo as string);
    await c.http.post(`/invitaciones/${tokenAceptado}/aceptar`).set(bearer(tokenDe(aceptado))).expect(200);
    await c.http.post(`/invitaciones/${tokenAceptado}/aceptar`).set(bearer(tokenDe(aceptado)))
      .expect(409).expect(({ body }) => expect(body.codigo).toBe('INVITACION_NO_VIGENTE'));

    const segunda = await crearInvitacion(tokenDe(admin), familiaId, cancelado.datos.correo);
    const tokenCancelado = tokenDelCorreo(cancelado.datos.correo as string);
    await c.http.post(`/familias/${familiaId}/invitaciones/${segunda.body.id}/cancelar`)
      .set(bearer(tokenDe(admin))).expect(204);
    await c.http.post(`/invitaciones/${tokenCancelado}/aceptar`).set(bearer(tokenDe(cancelado)))
      .expect(409).expect(({ body }) => expect(body.codigo).toBe('INVITACION_NO_VIGENTE'));
    expect(primera.body.id).not.toBe(segunda.body.id);
  });

  it('bloquea miembros existentes y duplicados vigentes, y permite reemplazar una vencida', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const pendiente = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));

    const miembro = await c.http.post(`/familias/${familiaId}/invitaciones`).set(bearer(tokenDe(admin)))
      .send({ correo: admin.datos.correo, rol: 'EDITOR' }).expect(409);
    expect(miembro.body.codigo).toBe('YA_ES_MIEMBRO');

    const primera = await crearInvitacion(tokenDe(admin), familiaId, pendiente.datos.correo);
    const duplicada = await c.http.post(`/familias/${familiaId}/invitaciones`).set(bearer(tokenDe(admin)))
      .send({ correo: pendiente.datos.correo, rol: 'LECTOR' }).expect(409);
    expect(duplicada.body.codigo).toBe('INVITACION_PENDIENTE');

    await c.pool.query(
      `UPDATE invitacion_familia
          SET creada_en = now() - interval '8 days', expira_en = now() - interval '1 day'
        WHERE id = $1`,
      [primera.body.id],
    );
    const reemplazo = await crearInvitacion(tokenDe(admin), familiaId, pendiente.datos.correo, 'LECTOR');
    expect(reemplazo.body.rol).toBe('LECTOR');
    const anteriores = await c.pool.query('SELECT estado FROM invitacion_familia WHERE id = $1', [primera.body.id]);
    expect(anteriores.rows[0].estado).toBe('EXPIRADA');
  });

  it('valida roles y devuelve correoEnviado false si falla el servicio de correo', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    for (const rol of ['ADMIN', 'OTRO']) {
      await c.http.post(`/familias/${familiaId}/invitaciones`).set(bearer(tokenDe(admin)))
        .send({ correo: 'nuevo@correo.mx', rol }).expect(400);
    }

    c.mail.fallarInvitaciones = true;
    const resultado = await c.http.post(`/familias/${familiaId}/invitaciones`).set(bearer(tokenDe(admin)))
      .send({ correo: 'correo-falla@correo.mx', rol: 'EDITOR' }).expect(201);
    expect(resultado.body).toMatchObject({ correo: 'correo-falla@correo.mx', correoEnviado: false });
    const guardada = await c.pool.query('SELECT estado FROM invitacion_familia WHERE id = $1', [resultado.body.id]);
    expect(guardada.rows[0].estado).toBe('PENDIENTE');
    c.mail.fallarInvitaciones = false;
  });

  it('crea familia para un usuario individual con espacio y categorías, y bloquea un segundo intento', async () => {
    const usuario = await usuarioActivo(c);
    const respuesta = await c.http.post('/familias').set(bearer(tokenDe(usuario)))
      .send({ nombre: 'Familia Individual' }).expect(201);
    expect(respuesta.body).toEqual({ id: expect.any(String), nombre: 'Familia Individual' });

    const miembro = await c.pool.query(
      `SELECT rol_codigo FROM miembro_familia WHERE familia_id = $1 AND usuario_id = $2 AND estado = 'ACTIVO'`,
      [respuesta.body.id, usuarioIdDe(usuario)],
    );
    const espacio = await c.pool.query(
      `SELECT id FROM espacio_financiero WHERE tipo = 'FAMILIAR' AND familia_id = $1`,
      [respuesta.body.id],
    );
    const categorias = await c.pool.query(
      `SELECT count(*)::int AS total FROM categoria WHERE espacio_id = $1 AND tipo = 'GASTO' AND es_predeterminada`,
      [espacio.rows[0].id],
    );
    expect(miembro.rows[0].rol_codigo).toBe('ADMIN');
    expect(categorias.rows[0].total).toBe(9);

    const segundoIntento = await c.http.post('/familias').set(bearer(tokenDe(usuario)))
      .send({ nombre: 'Otra familia' }).expect(409);
    expect(segundoIntento.body.codigo).toBe('YA_TIENE_FAMILIA');
  });

  it('lista miembros activos y oculta invitaciones pendientes a EDITOR', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const editor = await usuarioActivo(c);
    const pendiente = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const invitacionEditor = await crearInvitacion(tokenDe(admin), familiaId, editor.datos.correo);
    await c.http.post(`/invitaciones/${tokenDelCorreo(editor.datos.correo as string)}/aceptar`)
      .set(bearer(tokenDe(editor))).expect(200);
    await crearInvitacion(tokenDe(admin), familiaId, pendiente.datos.correo, 'LECTOR');

    const detalleAdmin = await c.http.get(`/familias/${familiaId}`).set(bearer(tokenDe(admin))).expect(200);
    const detalleEditor = await c.http.get(`/familias/${familiaId}`).set(bearer(tokenDe(editor))).expect(200);
    expect(detalleAdmin.body.miRol).toBe('ADMIN');
    expect(detalleAdmin.body.miembros).toHaveLength(2);
    expect(detalleAdmin.body.invitacionesPendientes).toHaveLength(1);
    expect(detalleAdmin.body.invitacionesPendientes[0]).toMatchObject({ correo: pendiente.datos.correo, rol: 'LECTOR' });
    expect(detalleEditor.body.miRol).toBe('EDITOR');
    expect(detalleEditor.body.miembros).toHaveLength(2);
    expect(detalleEditor.body.invitacionesPendientes).toEqual([]);
    expect(invitacionEditor.body.rol).toBe('EDITOR');
  });

  it('serializa dos aceptaciones simultáneas y crea un solo miembro', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    await crearInvitacion(tokenDe(admin), familiaId, invitado.datos.correo);
    const token = tokenDelCorreo(invitado.datos.correo as string);

    const respuestas = await Promise.all([
      c.http.post(`/invitaciones/${token}/aceptar`).set(bearer(tokenDe(invitado))),
      c.http.post(`/invitaciones/${token}/aceptar`).set(bearer(tokenDe(invitado))),
    ]);

    expect(respuestas.map((respuesta) => respuesta.status).sort()).toEqual([200, 409]);
    const miembros = await c.pool.query(
      'SELECT count(*)::int AS total FROM miembro_familia WHERE familia_id = $1 AND usuario_id = $2',
      [familiaId, usuarioIdDe(invitado)],
    );
    expect(miembros.rows[0].total).toBe(1);
  });

  it('devuelve 404 para un token inexistente', async () => {
    await c.http.get('/invitaciones/token-inexistente')
      .expect(404).expect(({ body }) => expect(body.codigo).toBe('INVITACION_NO_ENCONTRADA'));
  });
});
