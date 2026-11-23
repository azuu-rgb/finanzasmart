import { Ctx, cerrar, iniciar, usuarioActivo } from './harness';

let c: Ctx;
beforeAll(async () => { c = await iniciar(); });
afterAll(() => cerrar(c));

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const usuarioIdDe = (sesion: any) => sesion.verificacion.body.usuario.id as string;
const tokenDe = (sesion: any) => sesion.verificacion.body.accessToken as string;

async function familiaIdDe(usuarioId: string): Promise<string> {
  const r = await c.pool.query(
    `SELECT familia_id FROM miembro_familia
      WHERE usuario_id = $1 AND estado = 'ACTIVO' AND rol_codigo = 'ADMIN'
      ORDER BY unido_en DESC LIMIT 1`,
    [usuarioId],
  );
  return r.rows[0].familia_id as string;
}

async function codigoDe(familiaId: string): Promise<string> {
  const r = await c.pool.query(`SELECT codigo_union FROM familia WHERE id = $1`, [familiaId]);
  return r.rows[0].codigo_union as string;
}

async function usosDe(familiaId: string): Promise<number> {
  const r = await c.pool.query(`SELECT codigo_union_usos FROM familia WHERE id = $1`, [familiaId]);
  return r.rows[0].codigo_union_usos as number;
}

describe('Unirse a una familia por código', () => {
  it('une a un usuario individual como EDITOR e incrementa los usos', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR', nombreFamilia: 'Rodríguez' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const codigo = await codigoDe(familiaId);

    const r = await c.http.post('/familias/unirse').set(bearer(tokenDe(invitado)))
      .send({ codigo }).expect(201);
    expect(r.body).toMatchObject({ familiaId, familia: 'Rodríguez', rol: 'EDITOR' });

    const miembro = await c.pool.query(
      `SELECT rol_codigo, estado FROM miembro_familia WHERE familia_id = $1 AND usuario_id = $2`,
      [familiaId, usuarioIdDe(invitado)],
    );
    expect(miembro.rows[0]).toEqual({ rol_codigo: 'EDITOR', estado: 'ACTIVO' });
    expect(await usosDe(familiaId)).toBe(1);
  });

  it('acepta el código en minúsculas (normaliza)', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const codigo = (await codigoDe(familiaId)).toLowerCase();

    const r = await c.http.post('/familias/unirse').set(bearer(tokenDe(invitado)))
      .send({ codigo }).expect(201);
    expect(r.body).toMatchObject({ familiaId, rol: 'EDITOR' });
  });

  it('rechaza un código inexistente o mal formado', async () => {
    const invitado = await usuarioActivo(c);

    const inexistente = await c.http.post('/familias/unirse').set(bearer(tokenDe(invitado)))
      .send({ codigo: 'FAM-ZZZZ-ZZZZ' }).expect(400);
    expect(inexistente.body.codigo).toBe('CODIGO_FAMILIA_INVALIDO');

    await c.http.post('/familias/unirse').set(bearer(tokenDe(invitado)))
      .send({ codigo: 'corto' }).expect(400);
  });

  it('no incrementa los usos al unirse dos veces (idempotente)', async () => {
    const admin = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const invitado = await usuarioActivo(c);
    const familiaId = await familiaIdDe(usuarioIdDe(admin));
    const codigo = await codigoDe(familiaId);

    await c.http.post('/familias/unirse').set(bearer(tokenDe(invitado))).send({ codigo }).expect(201);
    const segunda = await c.http.post('/familias/unirse').set(bearer(tokenDe(invitado))).send({ codigo }).expect(201);
    expect(segunda.body).toMatchObject({ familiaId, rol: 'EDITOR', yaEraMiembro: true });
    expect(await usosDe(familiaId)).toBe(1);
  });

  it('rechaza a quien ya pertenece a otra familia', async () => {
    const admin1 = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const admin2 = await usuarioActivo(c, { plan: 'FAMILIAR' });
    const familiaId = await familiaIdDe(usuarioIdDe(admin1));
    const codigo = await codigoDe(familiaId);

    const r = await c.http.post('/familias/unirse').set(bearer(tokenDe(admin2)))
      .send({ codigo }).expect(409);
    expect(r.body.codigo).toBe('YA_TIENE_FAMILIA');
  });
});
