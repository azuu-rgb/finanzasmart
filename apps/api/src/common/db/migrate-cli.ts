import { join } from 'path';
import { loadEnv } from '../../config/env';
import { migrate } from './migrate';
import { crearPool } from './pool';

(async () => {
  const pool = crearPool(loadEnv().databaseUrl);
  const hechas = await migrate(pool, join(__dirname, '..', '..', '..', 'db', 'migrations'));
  console.log(hechas.length ? `Migraciones aplicadas: ${hechas.join(', ')}` : 'Sin migraciones pendientes');
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });
