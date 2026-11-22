import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';

export interface EspacioReporte {
  id: string;
  tipo: 'PERSONAL' | 'FAMILIAR';
  puedeVer: boolean;
}

export interface CategoriaReporteRow {
  categoria_id: string | null;
  categoria_nombre: string | null;
  total: string | number;
}

@Injectable()
export class ReportesRepository {
  constructor(private readonly db: DatabaseService) {}

  async espacioAccesible(usuarioId: string, espacioId: string): Promise<EspacioReporte | undefined> {
    const r = await this.db.pool.query(
      `SELECT e.id, e.tipo,
              (e.tipo = 'PERSONAL' OR rp_ver.permiso_codigo IS NOT NULL) AS puede_ver
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
         LEFT JOIN rol_permiso rp_ver ON rp_ver.rol_codigo = m.rol_codigo AND rp_ver.permiso_codigo = 'MOVIMIENTO_VER_TODOS'
        WHERE e.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, espacioId],
    );
    const e = r.rows[0];
    return e && { id: e.id, tipo: e.tipo, puedeVer: e.puede_ver };
  }

  async porCategoria(espacioId: string, filtros: {
    desde?: string;
    hasta?: string;
    tipo: 'GASTO' | 'INGRESO';
    soloPropios: boolean;
    usuarioId: string;
  }): Promise<CategoriaReporteRow[]> {
    const r = await this.db.pool.query(
      `SELECT m.categoria_id, c.nombre AS categoria_nombre, SUM(m.monto) AS total
         FROM movimiento m
         LEFT JOIN categoria c ON c.id = m.categoria_id
        WHERE m.espacio_id = $1
          AND m.eliminado_en IS NULL
          AND m.tipo = $2
          AND ($3::date IS NULL OR m.fecha_operacion >= $3::date)
          AND ($4::date IS NULL OR m.fecha_operacion <= $4::date)
          AND (NOT $5::boolean OR m.registrado_por = $6::uuid)
        GROUP BY m.categoria_id, c.nombre
        ORDER BY total DESC, c.nombre`,
      [espacioId, filtros.tipo, filtros.desde ?? null, filtros.hasta ?? null, filtros.soloPropios, filtros.usuarioId],
    );
    return r.rows;
  }
}
