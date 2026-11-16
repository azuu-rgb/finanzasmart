import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';
import { conectarConReintento } from './pool';

/** Aplica en orden los .sql de db/migrations que aún no se hayan ejecutado. */
export async function migrate(pool: Pool, dir: string): Promise<string[]> {
  const client = await conectarConReintento(pool);
  let locked = false;
  try {
    await client.query('SELECT pg_advisory_lock($1, $2)', [1_146_711_890, 1]);
    locked = true;
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())`);
    const hechas = new Set((await client.query('SELECT nombre FROM schema_migrations')).rows.map((r) => r.nombre));
    const aplicadas: string[] = [];
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
      if (hechas.has(f)) continue;
      try {
        await client.query('BEGIN');
        await client.query(readFileSync(join(dir, f), 'utf8'));
        await client.query('INSERT INTO schema_migrations(nombre) VALUES ($1)', [f]);
        await client.query('COMMIT');
        aplicadas.push(f);
      } catch (e) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw new Error(`Migración ${f} falló: ${(e as Error).message}`);
      }
    }
    return aplicadas;
  } finally {
    if (locked) {
      try {
        await client.query('SELECT pg_advisory_unlock($1, $2)', [1_146_711_890, 1]);
      } catch (error) {
        client.release(error instanceof Error ? error : new Error('No se pudo liberar el advisory lock de migraciones'));
        throw error;
      }
    }
    client.release();
  }
}
