import { opcionesPool } from '../../src/common/db/pool';

describe('configuración del pool PostgreSQL', () => {
  it('limita conexiones y conecta a Neon por TLS validando certificados', () => {
    const opciones = opcionesPool('postgresql://usuario:clave@ep.example.neon.tech/app?sslmode=require');
    expect(opciones).toMatchObject({
      max: 5,
      connectionTimeoutMillis: 15_000,
      ssl: { rejectUnauthorized: true },
    });
    expect(opciones.connectionString).not.toContain('sslmode');
  });

  it('mantiene la conexión local sin TLS si no se solicita', () => {
    const opciones = opcionesPool('postgresql://finanzas:finanzas@localhost:5432/finanzasmart');
    expect(opciones).toMatchObject({ max: 5, connectionTimeoutMillis: 15_000 });
    expect(opciones.ssl).toBeUndefined();
  });

  it('respeta sslmode=disable', () => {
    const opciones = opcionesPool('postgresql://u:p@localhost/db?sslmode=disable');
    expect(opciones.ssl).toBeUndefined();
  });
});
