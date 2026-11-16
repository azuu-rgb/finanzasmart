import { Ctx, cerrar, cookie, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const galleta = (r: { headers: any }) => (cookie(r as any) as string).split(';')[0];
const auditorias = async (correo: string, accion: string) =>
  (await c.pool.query(`SELECT count(*)::int AS n FROM auditoria a JOIN usuario u ON u.id=a.usuario_id WHERE u.correo=$1 AND a.accion=$2`, [correo, accion])).rows[0].n as number;

describe('P1-02 · Perfil: ver y actualizar datos', () => {
  it('requiere sesión iniciada', async () => {
    await c.http.get('/perfil').expect(401);
    await c.http.patch('/perfil').send({ nombres: 'X' }).expect(401);
    await c.http.post('/perfil/contrasena').send({ actual: 'a', nueva: 'Nueva12345' }).expect(401);
  });

  it('devuelve los datos del usuario con la moneda por defecto (MXN)', async () => {
    const { datos, verificacion } = await usuarioActivo(c);
    const r = await c.http.get('/perfil').set(bearer(verificacion.body.accessToken)).expect(200);
    expect(r.body).toEqual({ correo: datos.correo, nombres: 'Ana', apellidos: 'Pérez López', telefono: '+528711234567', monedaCodigo: 'MXN' });
    expect(r.body).not.toHaveProperty('password_hash');
  });

  it('Actualizar datos del perfil: guarda nombre y moneda, conserva lo demás y registra la bitácora', async () => {
    const { datos, verificacion } = await usuarioActivo(c);
    const t = verificacion.body.accessToken;
    const r = await c.http.patch('/perfil').set(bearer(t)).send({ nombres: '  Ana María ', monedaCodigo: 'usd' }).expect(200);
    expect(r.body).toMatchObject({ nombres: 'Ana María', apellidos: 'Pérez López', telefono: '+528711234567', monedaCodigo: 'USD' });
    const otra = await c.http.get('/perfil').set(bearer(t)).expect(200);
    expect(otra.body.monedaCodigo).toBe('USD');
    expect(await auditorias(datos.correo, 'ACTUALIZAR')).toBe(1);
    // una segunda edición reutiliza la fila de preferencias ya creada
    const r2 = await c.http.patch('/perfil').set(bearer(t)).send({ monedaCodigo: 'EUR', telefono: '871 765 4321' }).expect(200);
    expect(r2.body).toMatchObject({ monedaCodigo: 'EUR', telefono: '+528717654321', nombres: 'Ana María' });
  });

  it('rechaza datos inválidos sin modificar nada', async () => {
    const { verificacion } = await usuarioActivo(c);
    const t = verificacion.body.accessToken;
    const a = await c.http.patch('/perfil').set(bearer(t)).send({ telefono: '12345678' }).expect(422);
    expect(a.body.codigo).toBe('TELEFONO_INVALIDO');
    const b = await c.http.patch('/perfil').set(bearer(t)).send({ monedaCodigo: 'ZZZ' }).expect(422);
    expect(b.body.codigo).toBe('MONEDA_INVALIDA');
    await c.http.patch('/perfil').set(bearer(t)).send({ nombres: '' }).expect(400);
    const p = await c.http.get('/perfil').set(bearer(t)).expect(200);
    expect(p.body).toMatchObject({ nombres: 'Ana', monedaCodigo: 'MXN' });
  });
});

describe('P1-02 · Perfil: cambiar contraseña', () => {
  it('Cambiar contraseña: la nueva sirve, la vieja no, y se cierran las otras sesiones (la actual sigue viva)', async () => {
    const { datos, verificacion } = await usuarioActivo(c);
    const t = verificacion.body.accessToken;
    const cookieActual = galleta(verificacion);
    const otra = await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
    const cookieOtra = galleta(otra);

    await c.http.post('/perfil/contrasena').set(bearer(t)).send({ actual: datos.password, nueva: 'NuevaClave99' }).expect(204);

    await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(401);
    await c.http.post('/auth/login').send({ correo: datos.correo, password: 'NuevaClave99' }).expect(200);
    await c.http.post('/auth/refresh').set('Cookie', cookieOtra).expect(401);       // la otra sesión se cerró
    await c.http.post('/auth/refresh').set('Cookie', cookieActual).expect(200);     // la sesión actual sigue activa
    expect(await auditorias(datos.correo, 'CAMBIO_PASSWORD')).toBe(1);
    const { rows } = await c.pool.query(`SELECT password_hash FROM usuario WHERE correo=$1`, [datos.correo]);
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
  });

  it('Contraseña actual incorrecta: rechaza el cambio y mantiene la anterior', async () => {
    const { datos, verificacion } = await usuarioActivo(c);
    const t = verificacion.body.accessToken;
    const r = await c.http.post('/perfil/contrasena').set(bearer(t)).send({ actual: 'Equivocada1', nueva: 'NuevaClave99' }).expect(401);
    expect(r.body.codigo).toBe('CONTRASENA_ACTUAL_INCORRECTA');
    await c.http.post('/auth/login').send({ correo: datos.correo, password: datos.password }).expect(200);
    await c.http.post('/auth/login').send({ correo: datos.correo, password: 'NuevaClave99' }).expect(401);
    expect(await auditorias(datos.correo, 'CAMBIO_PASSWORD')).toBe(0);
  });

  it('rechaza una nueva contraseña débil o igual a la actual', async () => {
    const { datos, verificacion } = await usuarioActivo(c);
    const t = verificacion.body.accessToken;
    await c.http.post('/perfil/contrasena').set(bearer(t)).send({ actual: datos.password, nueva: 'corta' }).expect(400);
    await c.http.post('/perfil/contrasena').set(bearer(t)).send({ actual: datos.password, nueva: 'sinnumeros' }).expect(400);
    const r = await c.http.post('/perfil/contrasena').set(bearer(t)).send({ actual: datos.password, nueva: datos.password }).expect(422);
    expect(r.body.codigo).toBe('CONTRASENA_REPETIDA');
  });
});
