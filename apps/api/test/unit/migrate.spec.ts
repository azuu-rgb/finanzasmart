import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Pool } from 'pg';
import { migrate } from '../../src/common/db/migrate';

describe('migraciones', () => {
  it('toma el advisory lock antes de consultar y lo libera después de migrar', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'finanzasmart-migrations-'));
    writeFileSync(join(dir, '0001.sql'), 'SELECT 1;');
    const queries: string[] = [];
    const client = {
      query: jest.fn(async (sql: string) => {
        queries.push(sql);
        return { rows: sql === 'SELECT nombre FROM schema_migrations' ? [] : [] };
      }),
      release: jest.fn(),
    };
    const pool = { connect: jest.fn().mockResolvedValue(client) } as unknown as Pool;

    try {
      await expect(migrate(pool, dir)).resolves.toEqual(['0001.sql']);
      expect(queries[0]).toContain('pg_advisory_lock');
      expect(queries.findIndex((sql) => sql.includes('CREATE TABLE IF NOT EXISTS schema_migrations'))).toBeGreaterThan(0);
      expect(queries.at(-1)).toContain('pg_advisory_unlock');
      expect(client.release).toHaveBeenCalledTimes(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
