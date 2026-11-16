import { Pool, PoolConfig } from 'pg';

export function opcionesPool(databaseUrl: string): PoolConfig {
  const url = new URL(databaseUrl);
  const sslmode = url.searchParams.get('sslmode');
  const usaTls = sslmode !== null && sslmode !== 'disable';
  url.searchParams.delete('sslmode');
  url.searchParams.delete('sslrootcert');
  url.searchParams.delete('sslcert');
  url.searchParams.delete('sslkey');
  return {
    connectionString: url.toString(),
    max: 5,
    connectionTimeoutMillis: 15_000,
    ...(usaTls ? { ssl: { rejectUnauthorized: true } } : {}),
  };
}

export function crearPool(databaseUrl: string): Pool {
  return new Pool(opcionesPool(databaseUrl));
}

export async function conectarConReintento(pool: Pool) {
  try {
    return await pool.connect();
  } catch (primero) {
    try {
      return await pool.connect();
    } catch (segundo) {
      throw new AggregateError([primero, segundo], 'No se pudo conectar con PostgreSQL después de dos intentos');
    }
  }
}
