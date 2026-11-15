import { Ctx, cerrar, cookie, datosRegistro, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

describe('P1-01 · Registro y verificación por código de correo', () => {
  it('Registro exitoso: crea la cuenta pendiente, guarda hash Argon2id y envía un código alfanumérico', async () => {
    const d = datosRegistro();
    const r = await c.http.post('/auth/registro').send(d).expect(201);
    expect(r.body.correo).toBe(d.correo);
    const codigo = c.mail.ultimoCodigo(d.correo);
    expect(codigo).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    const { rows } = await c.pool.query(
      `SELECT u.estado, u.password_hash, p.telefono, t.token_hash FROM usuario u
         JOIN perfil_usuario p ON p.usuario_id=u.id JOIN token_seguridad t ON t.usuario_id=u.id WHERE u.correo=$1`, [d.correo]);
    expect(rows[0].estado).toBe('PENDIENTE');
    expect(rows[0].password_hash).toMatch(/^\$argon2id\$/);
    expect(rows[0].password_hash).not.toContain(d.password);
    expect(rows[0].telefono).toBe('+528711234567');
    expect(rows[0].token_hash).not.toContain(codigo); // el código nunca se guarda en claro
  });

  it('Verificación: con el código correcto activa la cuenta, crea su espacio personal e inicia sesión', async () => {
    const { datos, verificacion } = await usuarioActivo(c);
    expect(verificacion.body.accessToken).toBeDefined();
    const ck = cookie(verificacion)!;
    expect(ck).toContain('HttpOnly');
    expect(ck).toContain('SameSite=Strict');
    const { rows } = await c.pool.query(
      `SELECT u.estado, u.correo_verificado_en, e.tipo,
              (SELECT count(*) FROM categoria WHERE espacio_id=e.id) AS categorias,
              (SELECT count(*) FROM cuenta_financiera WHERE espacio_id=e.id AND nombre='Efectivo') AS cuentas
         FROM usuario u JOIN espacio_financiero e ON e.usuario_id=u.id WHERE u.correo=$1`, [datos.correo]);
    expect(rows[0]).toMatchObject({ estado: 'ACTIVO', tipo: 'PERSONAL', categorias: '14', cuentas: '1' });
    expect(rows[0].correo_verificado_en).not.toBeNull();
    const yo = await c.http.get('/auth/yo').set('Authorization', `Bearer ${verificacion.body.accessToken}`).expect(200);
    expect(yo.body.usuario.correo).toBe(datos.correo);
    expect(yo.body.espacios).toHaveLength(1);
  });

  it('Correo ya registrado: responde 409', async () => {
    const { datos } = await usuarioActivo(c);
    const r = await c.http.post('/auth/registro').send({ ...datosRegistro(), correo: datos.correo.toUpperCase() }).expect(409);
    expect(r.body.codigo).toBe('CORREO_REGISTRADO');
  });

  it.each([
    ['contraseña débil', { password: 'abc' }],
    ['correo inválido', { correo: 'no-es-correo' }],
    ['teléfono inválido', { telefono: '123' }],
    ['plan inexistente', { plan: 'EMPRESA' }],
    ['familia en plan individual', { plan: 'INDIVIDUAL', nombreFamilia: 'X' }],
    ['campo no permitido', { rol: 'ADMIN' }],
  ])('Datos inválidos (%s): responde 400 y no crea la cuenta', async (_n, cambio) => {
    const d = datosRegistro(cambio);
    await c.http.post('/auth/registro').send(d).expect(400);
    const { rowCount } = await c.pool.query('SELECT 1 FROM usuario WHERE correo=$1', [d.correo]);
    expect(rowCount).toBe(0);
  });

  it('Código incorrecto: informa los intentos restantes y, tras 5 fallos, bloquea incluso el código correcto', async () => {
    const d = datosRegistro();
    await c.http.post('/auth/registro').send(d).expect(201);
    const real = c.mail.ultimoCodigo(d.correo);
    const r1 = await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: 'AAAAAAAA' }).expect(400);
    expect(r1.body).toMatchObject({ codigo: 'CODIGO_INVALIDO', intentosRestantes: 4 });
    for (let i = 0; i < 4; i++) await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: 'AAAAAAAA' }).expect(400);
    const r6 = await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: real }).expect(429);
    expect(r6.body.codigo).toBe('CODIGO_BLOQUEADO');
  });

  it('Reenvío: invalida el código anterior y el nuevo funciona (respeta la espera de 60 s)', async () => {
    const d = datosRegistro();
    await c.http.post('/auth/registro').send(d).expect(201);
    const viejo = c.mail.ultimoCodigo(d.correo);
    await c.http.post('/auth/reenviar-codigo').send({ correo: d.correo }).expect(202);
    expect(c.mail.enviados.filter((e) => e.para === d.correo)).toHaveLength(1); // aún en espera
    await c.pool.query(`UPDATE token_seguridad SET creado_en = now() - interval '2 minutes', expira_en = now() + interval '8 minutes'
                         WHERE usuario_id=(SELECT id FROM usuario WHERE correo=$1)`, [d.correo]);
    await c.http.post('/auth/reenviar-codigo').send({ correo: d.correo }).expect(202);
    const nuevo = c.mail.ultimoCodigo(d.correo);
    expect(nuevo).not.toBe(viejo);
    await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: viejo }).expect(400);
    await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: nuevo.toLowerCase() }).expect(200); // no distingue mayúsculas
  });

  it('Código vencido: responde 400 CODIGO_EXPIRADO', async () => {
    const d = datosRegistro();
    await c.http.post('/auth/registro').send(d).expect(201);
    await c.pool.query(`UPDATE token_seguridad SET creado_en = now() - interval '20 minutes', expira_en = now() - interval '10 minutes'
                         WHERE usuario_id=(SELECT id FROM usuario WHERE correo=$1)`, [d.correo]);
    const r = await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: c.mail.ultimoCodigo(d.correo) }).expect(400);
    expect(r.body.codigo).toBe('CODIGO_EXPIRADO');
  });

  it('Un código no sirve dos veces ni para otro correo', async () => {
    const a = await usuarioActivo(c);
    await c.http.post('/auth/verificar').send({ correo: a.datos.correo, codigo: c.mail.ultimoCodigo(a.datos.correo) }).expect(400);
    const b = datosRegistro();
    await c.http.post('/auth/registro').send(b).expect(201);
    await c.http.post('/auth/verificar').send({ correo: b.correo, codigo: c.mail.ultimoCodigo(a.datos.correo) }).expect(400);
  });

  it('Registrarse de nuevo con un correo sin verificar reemplaza los datos y emite un código nuevo', async () => {
    const d = datosRegistro();
    await c.http.post('/auth/registro').send(d).expect(201);
    await c.http.post('/auth/registro').send({ ...d, nombres: 'Ana María', password: 'OtraClave456' }).expect(201);
    const { rows } = await c.pool.query(`SELECT p.nombres FROM perfil_usuario p JOIN usuario u ON u.id=p.usuario_id WHERE u.correo=$1`, [d.correo]);
    expect(rows[0].nombres).toBe('Ana María');
    await c.http.post('/auth/verificar').send({ correo: d.correo, codigo: c.mail.ultimoCodigo(d.correo) }).expect(200);
    await c.http.post('/auth/login').send({ correo: d.correo, password: 'OtraClave456' }).expect(200);
  });
});

describe('P1-01 · Plan familiar y código de familia', () => {
  it('Plan FAMILIAR nuevo: crea la familia, deja al usuario como ADMIN y le entrega un código para compartir', async () => {
    const { verificacion } = await usuarioActivo(c, { plan: 'FAMILIAR', nombreFamilia: 'Los Pérez' });
    const fam = verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    expect(fam).toMatchObject({ familia_nombre: 'Los Pérez', rol: 'ADMIN' });
    expect(fam.codigo_familia).toMatch(/^FAM-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    expect(verificacion.body.contexto.espacios).toHaveLength(2); // personal + familiar
  });

  it('Unirse con el código: el nuevo integrante queda como EDITOR y no ve el código de la familia', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const codigo = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR').codigo_familia;
    const m = await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: codigo.toLowerCase().replace(/-/g, ' ') });
    const fam = m.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR');
    expect(fam.rol).toBe('EDITOR');
    expect(fam.codigo_familia).toBeNull();
    const { rows } = await c.pool.query('SELECT codigo_union_usos FROM familia WHERE codigo_union=$1', [codigo]);
    expect(rows[0].codigo_union_usos).toBe(1);
  });

  it('Código de familia inexistente o vencido: se rechaza al registrarse', async () => {
    const r = await c.http.post('/auth/registro').send(datosRegistro({ plan: 'FAMILIAR', codigoFamilia: 'FAM-ZZZZ-ZZZZ' })).expect(400);
    expect(r.body.codigo).toBe('CODIGO_FAMILIA_INVALIDO');
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const codigo = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR').codigo_familia;
    await c.pool.query(`UPDATE familia SET codigo_union_expira_en = now() - interval '1 day' WHERE codigo_union=$1`, [codigo]);
    await c.http.post('/auth/registro').send(datosRegistro({ plan: 'FAMILIAR', codigoFamilia: codigo })).expect(400);
  });

  it('Código de familia agotado: no admite más integrantes', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const codigo = admin.verificacion.body.contexto.espacios.find((e: any) => e.tipo === 'FAMILIAR').codigo_familia;
    await c.pool.query('UPDATE familia SET codigo_union_max_usos = 1 WHERE codigo_union=$1', [codigo]);
    await usuarioActivo(c, { plan: 'FAMILIAR', codigoFamilia: codigo });
    await c.http.post('/auth/registro').send(datosRegistro({ plan: 'FAMILIAR', codigoFamilia: codigo })).expect(400);
  });

  it('No se puede indicar a la vez nombre de familia nueva y código de una existente', async () => {
    await c.http.post('/auth/registro').send(datosRegistro({ plan: 'FAMILIAR', nombreFamilia: 'X', codigoFamilia: 'FAM-AAAA-BBBB' })).expect(400);
  });
});
