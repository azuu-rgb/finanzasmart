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

describe('Cuentas', () => {
  it('lista las cuentas activas del espacio con su saldo derivado', async () => {
    const { verificacion } = await usuarioActivo(c);
    const usuarioId = verificacion.body.usuario.id as string;
    const espacioId = await espacioPersonal(usuarioId);
    await c.pool.query(`UPDATE cuenta_financiera SET saldo_inicial = 1000 WHERE espacio_id=$1`, [espacioId]);

    const r = await c.http.get(`/cuentas?espacioId=${espacioId}`)
      .set(bearer(verificacion.body.accessToken)).expect(200);

    expect(r.body).toHaveLength(1);
    expect(r.body[0]).toMatchObject({
      nombre: 'Efectivo', tipo: 'EFECTIVO', monedaCodigo: 'MXN', saldoActual: 1000, activa: true,
    });
  });

  it('oculta las cuentas a otro usuario', async () => {
    const propietario = await usuarioActivo(c);
    const otro = await usuarioActivo(c);
    const espacioId = await espacioPersonal(propietario.verificacion.body.usuario.id);

    const r = await c.http.get(`/cuentas?espacioId=${espacioId}`)
      .set(bearer(otro.verificacion.body.accessToken)).expect(404);
    expect(r.body.codigo).toBe('ESPACIO_NO_ENCONTRADO');
  });
});
