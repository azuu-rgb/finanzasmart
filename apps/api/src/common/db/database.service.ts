import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResultRow } from 'pg';
import { Env } from '../../config/env';
import { crearPool, conectarConReintento } from './pool';

export const ENV = Symbol('ENV');

export type Db = Pick<PoolClient, 'query'>;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly pool: Pool;
  constructor(@Inject(ENV) env: Env) {
    this.pool = crearPool(env.databaseUrl);
  }

  async query<T extends QueryResultRow = any>(sql: string, params: unknown[] = []): Promise<T[]> {
    const c = await conectarConReintento(this.pool);
    try { return (await c.query<T>(sql, params)).rows; }
    finally { c.release(); }
  }

  /** Ejecuta `fn` en una transacción; `usuarioId` queda disponible para la bitácora (fn_auditar). */
  async tx<T>(fn: (db: Db) => Promise<T>, usuarioId?: string): Promise<T> {
    const c = await conectarConReintento(this.pool);
    try {
      await c.query('BEGIN');
      if (usuarioId) await c.query("SELECT set_config('app.usuario_id', $1, true)", [usuarioId]);
      const r = await fn(c);
      await c.query('COMMIT');
      return r;
    } catch (e) {
      await c.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally {
      c.release();
    }
  }

  async onModuleDestroy() {
    await this.pool.end();
  }
}
