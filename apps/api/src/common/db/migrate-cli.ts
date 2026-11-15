import { join } from 'path';
import { Pool } from 'pg';
import { loadEnv } from '../../config/env';
import { migrate } from './migrate';

(async () => {
  const pool = new Pool({ connectionString: loadEnv().databaseUrl });
  const hechas = await migrate(pool, join(__dirname, '..', '..', '..', 'db', 'migrations'));
  console.log(hechas.length ? `Migraciones aplicadas: ${hechas.join(', ')}` : 'Sin migraciones pendientes');
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
