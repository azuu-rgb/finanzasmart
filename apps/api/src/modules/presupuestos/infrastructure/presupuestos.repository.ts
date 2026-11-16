import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface EspacioAccesible {
  id: string;
  tipo: 'PERSONAL' | 'FAMILIAR';
  monedaCodigo: string;
  puedeGestionar: boolean;
}

export interface PresupuestoRow {
  id: string;
  espacio_id: string;
  categoria_id: string;
  categoria_nombre: string;
  periodo: string;
  limite: string | number;
  umbral_alerta_pct: number;
  gastado: string | number;
  porcentaje_consumo: string | number;
  activo: boolean;
}

@Injectable()
export class PresupuestosRepository {
  constructor(private readonly db: DatabaseService) {}

  async espacioAccesible(usuarioId: string, espacioId: string, db: Pick<Db, 'query'> = this.db.pool): Promise<EspacioAccesible | undefined> {
    const r = await db.query(
      `SELECT e.id, e.tipo, e.moneda_codigo,
              (e.tipo = 'PERSONAL' OR rp.permiso_codigo IS NOT NULL) AS puede_gestionar
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
         LEFT JOIN rol_permiso rp ON rp.rol_codigo = m.rol_codigo AND rp.permiso_codigo = 'PRESUPUESTO_GESTIONAR'
        WHERE e.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, espacioId],
    );
    const e = r.rows[0];
    return e && { id: e.id, tipo: e.tipo, monedaCodigo: e.moneda_codigo, puedeGestionar: e.puede_gestionar };
  }

  async categorias(espacioId: string, tipo: 'GASTO' | 'INGRESO') {
    const r = await this.db.pool.query(
      `SELECT id, nombre, tipo FROM categoria
        WHERE espacio_id = $1 AND tipo = $2 AND activa
        ORDER BY nombre`,
      [espacioId, tipo],
    );
    return r.rows.map((c) => ({ id: c.id as string, nombre: c.nombre as string, tipo: c.tipo as 'GASTO' | 'INGRESO' }));
  }

  async categoriaGastoExiste(db: Pick<Db, 'query'>, espacioId: string, categoriaId: string): Promise<boolean> {
    const r = await db.query(
      `SELECT 1 FROM categoria WHERE id = $1 AND espacio_id = $2 AND tipo = 'GASTO'`,
      [categoriaId, espacioId],
    );
    return r.rowCount === 1;
  }

  async duplicadoActivo(db: Pick<Db, 'query'>, espacioId: string, categoriaId: string, periodoInicio: string, excluirId?: string): Promise<boolean> {
    const r = await db.query(
      `SELECT 1 FROM presupuesto
        WHERE espacio_id = $1 AND categoria_id = $2 AND periodo_inicio = $3::date
          AND activo AND ($4::uuid IS NULL OR id <> $4::uuid)
        LIMIT 1`,
      [espacioId, categoriaId, periodoInicio, excluirId ?? null],
    );
    return r.rowCount === 1;
  }

  async crear(db: Db, datos: {
    espacioId: string; categoriaId: string; periodoInicio: string; limite: number;
    umbralAlertaPct: number; monedaCodigo: string; usuarioId: string;
  }): Promise<string> {
    const r = await db.query(
      `INSERT INTO presupuesto (espacio_id, categoria_id, periodo_inicio, limite, umbral_alerta_pct, moneda_codigo, creado_por)
       VALUES ($1, $2, $3::date, $4, $5, $6, $7)
       RETURNING id`,
      [datos.espacioId, datos.categoriaId, datos.periodoInicio, datos.limite, datos.umbralAlertaPct, datos.monedaCodigo, datos.usuarioId],
    );
    return r.rows[0].id as string;
  }

  async actualizar(db: Db, id: string, datos: { limite?: number; umbralAlertaPct?: number; activo?: boolean }) {
    await db.query(
      `UPDATE presupuesto
          SET limite = COALESCE($2, limite),
              umbral_alerta_pct = COALESCE($3, umbral_alerta_pct),
              activo = COALESCE($4, activo),
              actualizado_en = now()
        WHERE id = $1`,
      [id, datos.limite ?? null, datos.umbralAlertaPct ?? null, datos.activo ?? null],
    );
  }

  async obtener(id: string, db: Pick<Db, 'query'> = this.db.pool): Promise<PresupuestoRow | undefined> {
    const r = await db.query(
      `SELECT p.id, p.espacio_id, p.categoria_id, c.nombre AS categoria_nombre,
              to_char(p.periodo_inicio, 'YYYY-MM') AS periodo,
              p.limite, p.umbral_alerta_pct,
              COALESCE(v.gastado, 0) AS gastado,
              COALESCE(v.porcentaje_consumo, 0) AS porcentaje_consumo,
              p.activo
         FROM presupuesto p
         JOIN categoria c ON c.id = p.categoria_id
         LEFT JOIN v_consumo_presupuesto v ON v.presupuesto_id = p.id
        WHERE p.id = $1`,
      [id],
    );
    return r.rows[0];
  }

  async listar(espacioId: string, periodo?: string): Promise<PresupuestoRow[]> {
    const r = await this.db.pool.query(
      `SELECT p.id, p.espacio_id, p.categoria_id, c.nombre AS categoria_nombre,
              to_char(p.periodo_inicio, 'YYYY-MM') AS periodo,
              p.limite, p.umbral_alerta_pct,
              COALESCE(v.gastado, 0) AS gastado,
              COALESCE(v.porcentaje_consumo, 0) AS porcentaje_consumo,
              p.activo
         FROM presupuesto p
         JOIN categoria c ON c.id = p.categoria_id
         LEFT JOIN v_consumo_presupuesto v ON v.presupuesto_id = p.id
        WHERE p.espacio_id = $1
          AND p.periodo_inicio = COALESCE($2::date, date_trunc('month', CURRENT_DATE)::date)
        ORDER BY c.nombre, p.id`,
      [espacioId, periodo ? `${periodo}-01` : null],
    );
    return r.rows;
  }
}
