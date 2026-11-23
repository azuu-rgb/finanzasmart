import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface PresupuestoAfectadoRow {
  presupuesto_id: string;
  categoria_id: string;
  categoria_nombre: string;
  limite: string | number;
  umbral_alerta_pct: number;
  gastado: string | number;
  porcentaje_consumo: string | number;
}

export interface NotificacionRow {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  entidad_tipo: string | null;
  entidad_id: string | null;
  creada_en: string;
  leida: boolean;
}

@Injectable()
export class NotificacionesRepository {
  constructor(private readonly db: DatabaseService) {}

  async presupuestosAfectados(
    db: Pick<Db, 'query'>,
    espacioId: string,
    categoriaId: string,
    fechaOperacion: string,
  ): Promise<PresupuestoAfectadoRow[]> {
    const r = await db.query(
      `SELECT v.presupuesto_id, p.categoria_id, c.nombre AS categoria_nombre,
              p.limite, p.umbral_alerta_pct, v.gastado, v.porcentaje_consumo
         FROM v_consumo_presupuesto v
         JOIN presupuesto p ON p.id = v.presupuesto_id
         JOIN categoria c ON c.id = p.categoria_id
        WHERE p.espacio_id = $1 AND p.activo
          AND v.periodo_inicio = date_trunc('month', $3::date)::date
          AND (p.categoria_id = $2
               OR p.categoria_id = (SELECT categoria_padre_id FROM categoria WHERE id = $2))`,
      [espacioId, categoriaId, fechaOperacion],
    );
    return r.rows;
  }

  async crearAlerta(db: Db, datos: {
    presupuestoId: string;
    nivel: 'UMBRAL' | 'EXCEDIDO';
    porcentajeConsumo: number;
    gastoAcumulado: number;
  }): Promise<string | null> {
    const r = await db.query(
      `INSERT INTO alerta_presupuesto (presupuesto_id, nivel, porcentaje_consumo, gasto_acumulado)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (presupuesto_id, nivel) DO NOTHING
       RETURNING id`,
      [datos.presupuestoId, datos.nivel, datos.porcentajeConsumo, datos.gastoAcumulado],
    );
    return r.rows[0]?.id ?? null;
  }

  async destinatarios(db: Pick<Db, 'query'>, espacioId: string): Promise<string[]> {
    const r = await db.query(
      `SELECT e.usuario_id AS id
         FROM espacio_financiero e
         JOIN usuario u ON u.id = e.usuario_id AND u.eliminado_en IS NULL
        WHERE e.id = $1 AND e.tipo = 'PERSONAL'
       UNION
       SELECT m.usuario_id AS id
         FROM espacio_financiero e
         JOIN miembro_familia m ON m.familia_id = e.familia_id AND m.estado = 'ACTIVO'
         JOIN usuario u ON u.id = m.usuario_id AND u.eliminado_en IS NULL
        WHERE e.id = $1 AND e.tipo = 'FAMILIAR'`,
      [espacioId],
    );
    return r.rows.map((row) => row.id as string);
  }

  async crearNotificacion(db: Db, datos: {
    usuarioId: string;
    titulo: string;
    mensaje: string;
    entidadTipo: string;
    entidadId: string;
  }): Promise<void> {
    await db.query(
      `INSERT INTO notificacion (usuario_id, tipo, titulo, mensaje, entidad_tipo, entidad_id)
       VALUES ($1, 'ALERTA_PRESUPUESTO', $2, $3, $4, $5)`,
      [datos.usuarioId, datos.titulo, datos.mensaje, datos.entidadTipo, datos.entidadId],
    );
  }

  async listar(usuarioId: string): Promise<NotificacionRow[]> {
    const r = await this.db.pool.query(
      `SELECT id, tipo, titulo, mensaje, entidad_tipo, entidad_id,
              to_char(creada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creada_en,
              (leida_en IS NOT NULL) AS leida
         FROM notificacion
        WHERE usuario_id = $1
        ORDER BY creada_en DESC, id DESC
        LIMIT 50`,
      [usuarioId],
    );
    return r.rows;
  }

  async noLeidas(usuarioId: string): Promise<number> {
    const r = await this.db.pool.query(
      `SELECT count(*)::int AS total FROM notificacion WHERE usuario_id = $1 AND leida_en IS NULL`,
      [usuarioId],
    );
    return r.rows[0].total as number;
  }

  async pertenece(usuarioId: string, id: string): Promise<boolean> {
    const r = await this.db.pool.query(
      `SELECT 1 FROM notificacion WHERE id = $1 AND usuario_id = $2`,
      [id, usuarioId],
    );
    return r.rowCount === 1;
  }

  async marcarLeida(usuarioId: string, id: string): Promise<void> {
    await this.db.pool.query(
      `UPDATE notificacion SET leida_en = now() WHERE id = $1 AND usuario_id = $2 AND leida_en IS NULL`,
      [id, usuarioId],
    );
  }
}
