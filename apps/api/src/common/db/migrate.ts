import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Pool } from 'pg';

/** Aplica en orden los .sql de db/migrations que aún no se hayan ejecutado. */
export async function migrate(pool: Pool, dir: string): Promise<string[]> {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    nombre text PRIMARY KEY, aplicada_en timestamptz NOT NULL DEFAULT now())`);
  const hechas = new Set((await pool.query('SELECT nombre FROM schema_migrations')).rows.map((r) => r.nombre));
  const aplicadas: string[] = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    if (hechas.has(f)) continue;
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      await c.query(readFileSync(join(dir, f), 'utf8'));
      await c.query('INSERT INTO schema_migrations(nombre) VALUES ($1)', [f]);
      await c.query('COMMIT');
      aplicadas.push(f);
    } catch (e) {
      await c.query('ROLLBACK');
      throw new Error(`Migración ${f} falló: ${(e as Error).message}`);
    } finally {
      c.release();
    }
  }
  return aplicadas;
}
