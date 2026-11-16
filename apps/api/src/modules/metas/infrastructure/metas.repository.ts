import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface EspacioMeta {
  id: string;
  tipo: 'PERSONAL' | 'FAMILIAR';
  monedaCodigo: string;
  puedeGestionar: boolean;
}

export interface MetaRow {
  id: string;
  espacio_id: string;
  nombre: string;
  descripcion: string | null;
  monto_objetivo: string | number;
  moneda_codigo: string;
  fecha_limite: string | null;
  estado: 'ACTIVA' | 'PAUSADA' | 'LOGRADA' | 'CANCELADA';
  aportado: string | number;
  porcentaje: string | number;
  restante: string | number;
}

export interface MetaAporteLock {
  id: string;
  espacio_id: string;
  monto_objetivo: string | number;
  estado: MetaRow['estado'];
}

export interface AporteRow {
  id: string;
  monto: string | number;
  fecha_aporte: string;
  nota: string | null;
}

@Injectable()
export class MetasRepository {
  constructor(private readonly db: DatabaseService) {}

  async espacioAccesible(usuarioId: string, espacioId: string, db: Pick<Db, 'query'> = this.db.pool): Promise<EspacioMeta | undefined> {
    const r = await db.query(
      `SELECT e.id, e.tipo, e.moneda_codigo,
              (e.tipo = 'PERSONAL' OR rp.permiso_codigo IS NOT NULL) AS puede_gestionar
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
         LEFT JOIN rol_permiso rp ON rp.rol_codigo = m.rol_codigo AND rp.permiso_codigo = 'META_GESTIONAR'
        WHERE e.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, espacioId],
    );
    const e = r.rows[0];
    return e && { id: e.id, tipo: e.tipo, monedaCodigo: e.moneda_codigo, puedeGestionar: e.puede_gestionar };
  }

  async listar(espacioId: string): Promise<MetaRow[]> {
    const r = await this.db.pool.query(
      `SELECT g.id, g.espacio_id, g.nombre, g.descripcion, g.monto_objetivo, g.moneda_codigo,
              to_char(g.fecha_limite, 'YYYY-MM-DD') AS fecha_limite, g.estado,
              v.aportado, v.porcentaje, v.restante
         FROM meta_ahorro g
         JOIN v_progreso_meta v ON v.meta_id = g.id
        WHERE g.espacio_id = $1 AND g.eliminada_en IS NULL
        ORDER BY CASE WHEN g.estado = 'ACTIVA' THEN 0 ELSE 1 END,
                 g.fecha_limite ASC NULLS LAST, g.creada_en ASC`,
      [espacioId],
    );
    return r.rows;
  }

  async obtener(db: Pick<Db, 'query'>, id: string): Promise<MetaRow | undefined> {
    const r = await db.query(
      `SELECT g.id, g.espacio_id, g.nombre, g.descripcion, g.monto_objetivo, g.moneda_codigo,
              to_char(g.fecha_limite, 'YYYY-MM-DD') AS fecha_limite, g.estado,
              v.aportado, v.porcentaje, v.restante
         FROM meta_ahorro g
         JOIN v_progreso_meta v ON v.meta_id = g.id
        WHERE g.id = $1 AND g.eliminada_en IS NULL`,
      [id],
    );
    return r.rows[0];
  }

  async bloquearParaAporte(db: Db, id: string): Promise<{ meta?: MetaAporteLock; estabaBloqueada: boolean }> {
    await db.query('SAVEPOINT bloquear_meta_aporte');
    try {
      const resultado = await db.query(
        `SELECT id, espacio_id, monto_objetivo, estado
           FROM meta_ahorro
          WHERE id = $1 AND eliminada_en IS NULL
          FOR UPDATE NOWAIT`,
        [id],
      );
      await db.query('RELEASE SAVEPOINT bloquear_meta_aporte');
      return { meta: resultado.rows[0], estabaBloqueada: false };
    } catch (error) {
      if (!esBloqueoEnUso(error)) throw error;
      await db.query('ROLLBACK TO SAVEPOINT bloquear_meta_aporte');
      const resultado = await db.query(
        `SELECT id, espacio_id, monto_objetivo, estado
           FROM meta_ahorro
          WHERE id = $1 AND eliminada_en IS NULL
          FOR UPDATE`,
        [id],
      );
      await db.query('RELEASE SAVEPOINT bloquear_meta_aporte');
      return { meta: resultado.rows[0], estabaBloqueada: true };
    }
  }

  async registrarAporte(db: Db, datos: {
    metaId: string;
    monto: number;
    fechaAporte: string;
    nota?: string;
    usuarioId: string;
  }): Promise<AporteRow> {
    const r = await db.query(
      `INSERT INTO aporte_meta (meta_id, monto, fecha_aporte, registrado_por, nota)
       VALUES ($1, $2, $3::date, $4, $5)
       RETURNING id, monto, to_char(fecha_aporte, 'YYYY-MM-DD') AS fecha_aporte, nota`,
      [datos.metaId, datos.monto, datos.fechaAporte, datos.usuarioId, datos.nota ?? null],
    );
    return r.rows[0];
  }

  async listarAportes(db: Pick<Db, 'query'>, metaId: string): Promise<AporteRow[]> {
    const r = await db.query(
      `SELECT id, monto, to_char(fecha_aporte, 'YYYY-MM-DD') AS fecha_aporte, nota
         FROM aporte_meta
        WHERE meta_id = $1 AND anulado_en IS NULL
        ORDER BY fecha_aporte DESC, creado_en DESC, id DESC`,
      [metaId],
    );
    return r.rows;
  }

  async marcarLograda(db: Db, id: string): Promise<void> {
    await db.query(
      `UPDATE meta_ahorro
          SET estado = 'LOGRADA', lograda_en = now()
        WHERE id = $1 AND estado = 'ACTIVA'`,
      [id],
    );
  }

  async nombreDuplicado(db: Pick<Db, 'query'>, espacioId: string, nombre: string, excluirId?: string): Promise<boolean> {
    const r = await db.query(
      `SELECT 1 FROM meta_ahorro
        WHERE espacio_id = $1 AND lower(nombre) = lower($2) AND eliminada_en IS NULL
          AND ($3::uuid IS NULL OR id <> $3::uuid)
        LIMIT 1`,
      [espacioId, nombre, excluirId ?? null],
    );
    return r.rowCount === 1;
  }

  async crear(db: Db, datos: {
    espacioId: string;
    nombre: string;
    descripcion?: string;
    montoObjetivo: number;
    monedaCodigo: string;
    fechaLimite: string;
    usuarioId: string;
  }): Promise<string> {
    const r = await db.query(
      `INSERT INTO meta_ahorro (espacio_id, nombre, descripcion, monto_objetivo, moneda_codigo, fecha_limite, creada_por)
       VALUES ($1, $2, $3, $4, $5, $6::date, $7)
       RETURNING id`,
      [
        datos.espacioId, datos.nombre, datos.descripcion ?? null, datos.montoObjetivo,
        datos.monedaCodigo, datos.fechaLimite, datos.usuarioId,
      ],
    );
    return r.rows[0].id as string;
  }

  async actualizar(db: Db, id: string, datos: {
    nombre?: string;
    descripcion?: string;
    montoObjetivo?: number;
    fechaLimite?: string;
    estado?: 'ACTIVA' | 'PAUSADA' | 'CANCELADA';
  }) {
    await db.query(
      `UPDATE meta_ahorro
          SET nombre = CASE WHEN $2::boolean THEN $3 ELSE nombre END,
              descripcion = CASE WHEN $4::boolean THEN $5 ELSE descripcion END,
              monto_objetivo = CASE WHEN $6::boolean THEN $7 ELSE monto_objetivo END,
              fecha_limite = CASE WHEN $8::boolean THEN $9::date ELSE fecha_limite END,
              estado = CASE WHEN $10::boolean THEN $11 ELSE estado END
        WHERE id = $1`,
      [
        id,
        datos.nombre !== undefined, datos.nombre ?? null,
        datos.descripcion !== undefined, datos.descripcion ?? null,
        datos.montoObjetivo !== undefined, datos.montoObjetivo ?? null,
        datos.fechaLimite !== undefined, datos.fechaLimite ?? null,
        datos.estado !== undefined, datos.estado ?? null,
      ],
    );
  }
}

function esBloqueoEnUso(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '55P03';
}
