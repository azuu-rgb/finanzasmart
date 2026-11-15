import { Ctx, cerrar, cookie, datosRegistro, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

describe('P1-01 · Inicio de sesión (solo correo y contraseña)', () => {
  it('Inicio de sesión exitoso: devuelve token, cookie de refresco y registra LOGIN en la bitácora', async () => {
    const { datos } = await usuarioActivo(c);
    const r = await c.http.post('/auth/login').send({ correo: datos.correo.toUpperCase(), password: datos.password }).expect(200);
    expect(r.body.accessToken).toBeDefined();
    expect(r.body.usuario).toMatchObject({ correo: datos.correo, nombres: 'Ana' });
    expect(r.body).not.toHaveProperty('refreshToken');
    expect(cookie(r)).toContain('HttpOnly');
    expect(c.mail.enviados.filter((e) => e.para === datos.correo)).toHaveLength(1); // el login NO pide código de nuevo
    const { rows } = await c.pool.query(
      `SELECT count(*)::int AS n FROM auditoria a JOIN usuario u ON u.id=a.usuario_id WHERE u.correo=$1 AND a.accion='LOGIN'`, [datos.correo]);
    expect(rows[0].n).toBe(2); // verificación + este login
  });

  it('Credenciales incorrectas: mismo mensaje con contraseña errónea y con correo inexistente', async () => {
    const { datos } = await usuarioActivo(c);
    const a = await c.http.post('/auth/login').send({ correo: datos.correo, password: 'Incorrecta1' }).expect(401);
    const b = await c.http.post('/auth/login').send({ correo: 'nadie@correo.mx', password: 'Incorrecta1' }).expect(401);
    expect(a.body).toEqual(b.body);
    expect(a.body.mensaje).toBe('Correo o contraseña incorrectos');
    expect(cookie(a)).toBeUndefined();
  });

  it('Bloqueo: tras 5 fallos consecutivos el sexto intento (aun con la contraseña correcta) recibe 423', async () => {
    const { datos } = await usuarioActivo(c);
    for (let i = 0; i < 5; i++) await c.http.post('/auth/login').send({ correo: datos.correo, password: 'Mala12345' }).expect(401);
    const r = await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(423);
    expect(r.body.codigo).toBe('CUENTA_BLOQUEADA');
    expect(r.body.bloqueadoHasta).toBeDefined();
    await c.pool.query(`UPDATE usuario SET bloqueado_hasta = now() - interval '1 second' WHERE correo=$1`, [datos.correo]);
    await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
  });

  it('Un acceso correcto reinicia el contador de fallos', async () => {
    const { datos } = await usuarioActivo(c);
    for (let i = 0; i < 4; i++) await c.http.post('/auth/login').send({ correo: datos.correo, password: 'Mala12345' }).expect(401);
    await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
    for (let i = 0; i < 4; i++) await c.http.post('/auth/login').send({ correo: datos.correo, password: 'Mala12345' }).expect(401);
    await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
  });

  it('Cuenta sin verificar: con la contraseña correcta se pide verificar el correo', async () => {
    const d = datosRegistro();
    await c.http.post('/auth/registro').send(d).expect(201);
    const r = await c.http.post('/auth/login').send({ correo: d.correo, password: d.password }).expect(403);
    expect(r.body.codigo).toBe('CORREO_NO_VERIFICADO');
  });

  it('Datos faltantes: responde 400', async () => {
    await c.http.post('/auth/login').send({ correo: 'x@y.mx' }).expect(400);
  });
});

describe('P1-01 · Sesión', () => {
  it('Refresco: rota el token; reutilizar el anterior cierra todas las sesiones del usuario', async () => {
    const { datos } = await usuarioActivo(c);
    const l = await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
    const viejo = cookie(l)!.split(';')[0];
    const r1 = await c.http.post('/auth/refresh').set('Cookie', viejo).expect(200);
    const nuevo = cookie(r1)!.split(';')[0];
    expect(nuevo).not.toBe(viejo);
    await c.http.post('/auth/refresh').set('Cookie', viejo).expect(401); // reutilización
    await c.http.post('/auth/refresh').set('Cookie', nuevo).expect(401); // sesiones revocadas
  });

  it('Refresco sin cookie o con cookie falsa: 401', async () => {
    await c.http.post('/auth/refresh').expect(401);
    await c.http.post('/auth/refresh').set('Cookie', 'fs_refresh=falso').expect(401);
  });

  it('Cerrar sesión: revoca el refresh token y registra LOGOUT', async () => {
    const { datos } = await usuarioActivo(c);
    const l = await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
    const ck = cookie(l)!.split(';')[0];
    await c.http.post('/auth/logout').set('Cookie', ck).expect(204);
    await c.http.post('/auth/refresh').set('Cookie', ck).expect(401);
    const { rows } = await c.pool.query(`SELECT count(*)::int n FROM auditoria a JOIN usuario u ON u.id=a.usuario_id WHERE u.correo=$1 AND accion='LOGOUT'`, [datos.correo]);
    expect(rows[0].n).toBe(1);
  });

  it('Rutas protegidas: sin token o con token alterado responden 401', async () => {
    await c.http.get('/auth/yo').expect(401);
    const { verificacion } = await usuarioActivo(c);
    await c.http.get('/auth/yo').set('Authorization', `Bearer ${verificacion.body.accessToken}x`).expect(401);
  });
});
