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

export interface ReporteMetaRow extends MetaRow {
  creada_en: string;
  total_aportado: string | number;
  cantidad_aportes: string | number;
  promedio_aporte: string | number | null;
  ultimo_aporte: string | null;
  eventos_total: string | number;
  evento_id: string | null;
  evento_tipo: 'APORTE' | 'CREADA' | 'ACTUALIZADA' | 'LOGRADA' | null;
  evento_fecha: string | null;
  evento_monto: string | number | null;
  integrante: string | null;
  acumulado_despues: string | number | null;
  datos_antes: Record<string, unknown> | null;
  datos_despues: Record<string, unknown> | null;
  serie_aportes: { fecha: string; acumulado: number }[] | null;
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

  async reportes(espacioId: string, opciones: {
    metaId?: string;
    desde?: string;
    hasta?: string;
    estado: 'ACTIVAS' | 'LOGRADAS' | 'TODAS';
    limite: number;
  }): Promise<ReporteMetaRow[]> {
    const r = await this.db.pool.query(
      `WITH metas AS (
         SELECT g.id, g.espacio_id, g.nombre, g.descripcion, g.monto_objetivo, g.moneda_codigo,
                to_char(g.fecha_limite, 'YYYY-MM-DD') AS fecha_limite,
                g.fecha_limite AS fecha_limite_orden,
                to_char(g.creada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creada_en,
                g.estado, v.aportado, v.porcentaje, v.restante
           FROM meta_ahorro g
           JOIN v_progreso_meta v ON v.meta_id = g.id
          WHERE g.espacio_id = $1 AND g.eliminada_en IS NULL
            AND ($2::uuid IS NULL OR g.id = $2::uuid)
            AND ($5::text = 'TODAS'
              OR ($5::text = 'ACTIVAS' AND g.estado = 'ACTIVA')
              OR ($5::text = 'LOGRADAS' AND g.estado = 'LOGRADA'))
       ),
       aportes_base AS (
         SELECT a.meta_id, a.id::text AS evento_id, 'APORTE'::text AS evento_tipo,
                to_char(a.fecha_aporte, 'YYYY-MM-DD') AS evento_fecha,
                a.fecha_aporte::timestamp AS orden_fecha, a.monto AS evento_monto,
                concat_ws(' ', p.nombres, p.apellidos) AS integrante,
                a.registrado_por, a.creado_en, a.nota,
                SUM(a.monto) OVER (
                  PARTITION BY a.meta_id ORDER BY a.fecha_aporte, a.creado_en, a.id
                  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
                ) AS acumulado_despues
           FROM aporte_meta a
           JOIN metas m ON m.id = a.meta_id
           LEFT JOIN perfil_usuario p ON p.usuario_id = a.registrado_por
          WHERE a.anulado_en IS NULL
       ),
       aportes_filtrados AS (
         SELECT a.*
           FROM aportes_base a
          WHERE ($3::date IS NULL OR a.evento_fecha::date >= $3::date)
            AND ($4::date IS NULL OR a.evento_fecha::date <= $4::date)
       ),
       auditoria_filtrada AS (
         SELECT a.entidad_id AS meta_id, a.id::text AS evento_id,
                CASE WHEN a.datos_despues ->> 'estado' = 'LOGRADA' THEN 'LOGRADA' ELSE 'ACTUALIZADA' END AS evento_tipo,
                to_char(a.ocurrido_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS evento_fecha,
                a.ocurrido_en AS orden_fecha, NULL::numeric AS evento_monto,
                concat_ws(' ', p.nombres, p.apellidos) AS integrante,
                a.datos_antes, a.datos_despues,
                CASE WHEN a.accion = 'CREAR' THEN 'CREADA' ELSE NULL END AS evento_creado
           FROM auditoria a
           JOIN metas m ON m.id = a.entidad_id
           LEFT JOIN perfil_usuario p ON p.usuario_id = a.usuario_id
          WHERE a.entidad = 'meta_ahorro'
            AND ($3::date IS NULL OR a.ocurrido_en::date >= $3::date)
            AND ($4::date IS NULL OR a.ocurrido_en::date <= $4::date)
       ),
       eventos AS (
         SELECT meta_id, evento_id, evento_tipo, evento_fecha, orden_fecha, evento_monto,
                integrante, acumulado_despues, NULL::jsonb AS datos_antes, NULL::jsonb AS datos_despues
           FROM aportes_filtrados
         UNION ALL
         SELECT meta_id, evento_id,
                COALESCE(evento_creado, evento_tipo), evento_fecha, orden_fecha, evento_monto,
                integrante, NULL::numeric, datos_antes, datos_despues
           FROM auditoria_filtrada
       ),
       eventos_rankeados AS (
         SELECT e.*, row_number() OVER (PARTITION BY meta_id ORDER BY orden_fecha DESC, evento_id DESC) AS numero,
                count(*) OVER (PARTITION BY meta_id) AS total_eventos
           FROM eventos e
       ),
       resumen AS (
         SELECT meta_id, SUM(evento_monto) AS total_aportado,
                COUNT(*)::int AS cantidad_aportes, AVG(evento_monto) AS promedio_aporte,
                MAX(evento_fecha) AS ultimo_aporte
           FROM aportes_filtrados
          GROUP BY meta_id
       ),
       aportes_diarios AS (
         SELECT meta_id, evento_fecha AS fecha, MAX(acumulado_despues) AS acumulado
           FROM aportes_base
          WHERE ($3::date IS NULL OR evento_fecha::date >= $3::date)
            AND ($4::date IS NULL OR evento_fecha::date <= $4::date)
          GROUP BY meta_id, evento_fecha
       ),
       series AS (
         SELECT meta_id, json_agg(json_build_object('fecha', fecha, 'acumulado', acumulado) ORDER BY fecha) AS serie_aportes
           FROM aportes_diarios
          GROUP BY meta_id
       )
       SELECT m.*, COALESCE(s.total_aportado, 0) AS total_aportado,
              COALESCE(s.cantidad_aportes, 0) AS cantidad_aportes, s.promedio_aporte, s.ultimo_aporte,
              COALESCE(e.total_eventos, 0) AS eventos_total, e.evento_id, e.evento_tipo,
              e.evento_fecha, e.evento_monto, e.integrante, e.acumulado_despues,
              e.datos_antes, e.datos_despues, se.serie_aportes
         FROM metas m
         LEFT JOIN resumen s ON s.meta_id = m.id
         LEFT JOIN series se ON se.meta_id = m.id
         LEFT JOIN eventos_rankeados e ON e.meta_id = m.id AND e.numero <= $6
        ORDER BY m.fecha_limite_orden ASC NULLS LAST, m.nombre ASC, e.orden_fecha DESC NULLS LAST`,
      [espacioId, opciones.metaId ?? null, opciones.desde ?? null, opciones.hasta ?? null, opciones.estado, opciones.limite],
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
