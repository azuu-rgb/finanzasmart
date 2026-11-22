import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';

export interface EspacioAnalisis {
  id: string;
  tipo: 'PERSONAL' | 'FAMILIAR';
  puedeVer: boolean;
}

export interface GastoMesRow {
  mes: string;
  total: string | number;
}

export interface GastoCategoriaRow {
  categoria_id: string | null;
  categoria_nombre: string | null;
  total: string | number;
}

export interface RecomendacionRow {
  id: string;
  tipo: string;
  severidad: 'INFO' | 'AVISO' | 'CRITICA';
  titulo: string;
  mensaje: string;
  evidencia: Record<string, unknown> | null;
  generada_en: string;
}

@Injectable()
export class AnalisisRepository {
  constructor(private readonly db: DatabaseService) {}

  async espacioAccesible(usuarioId: string, espacioId: string): Promise<EspacioAnalisis | undefined> {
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

  async primeraFechaGasto(espacioId: string, soloPropios: boolean, usuarioId: string): Promise<string | null> {
    const r = await this.db.pool.query(
      `SELECT to_char(MIN(fecha_operacion), 'YYYY-MM-DD') AS primera
         FROM movimiento
        WHERE espacio_id = $1 AND tipo = 'GASTO' AND eliminado_en IS NULL
          AND (NOT $2::boolean OR registrado_por = $3::uuid)`,
      [espacioId, soloPropios, usuarioId],
    );
    return r.rows[0]?.primera ?? null;
  }

  async gastoPorMes(
    espacioId: string,
    desde: string,
    hasta: string,
    soloPropios: boolean,
    usuarioId: string,
  ): Promise<GastoMesRow[]> {
    const r = await this.db.pool.query(
      `SELECT to_char(date_trunc('month', fecha_operacion), 'YYYY-MM') AS mes, SUM(monto) AS total
         FROM movimiento
        WHERE espacio_id = $1 AND tipo = 'GASTO' AND eliminado_en IS NULL
          AND fecha_operacion >= $2::date AND fecha_operacion <= $3::date
          AND (NOT $4::boolean OR registrado_por = $5::uuid)
        GROUP BY 1
        ORDER BY 1`,
      [espacioId, desde, hasta, soloPropios, usuarioId],
    );
    return r.rows;
  }

  async gastoPorCategoria(
    espacioId: string,
    desde: string,
    hasta: string,
    soloPropios: boolean,
    usuarioId: string,
  ): Promise<GastoCategoriaRow[]> {
    const r = await this.db.pool.query(
      `SELECT m.categoria_id, c.nombre AS categoria_nombre, SUM(m.monto) AS total
         FROM movimiento m
         LEFT JOIN categoria c ON c.id = m.categoria_id
        WHERE m.espacio_id = $1 AND m.tipo = 'GASTO' AND m.eliminado_en IS NULL
          AND m.fecha_operacion >= $2::date AND m.fecha_operacion <= $3::date
          AND (NOT $4::boolean OR m.registrado_por = $5::uuid)
        GROUP BY m.categoria_id, c.nombre`,
      [espacioId, desde, hasta, soloPropios, usuarioId],
    );
    return r.rows;
  }

  async existeRecomendacionCategoria(espacioId: string, categoriaId: string): Promise<boolean> {
    const r = await this.db.pool.query(
      `SELECT 1 FROM recomendacion
        WHERE espacio_id = $1 AND tipo = 'REDUCCION_GASTO'
          AND evidencia->>'categoriaId' = $2
        LIMIT 1`,
      [espacioId, categoriaId],
    );
    return r.rowCount === 1;
  }

  async crearRecomendacion(datos: {
    espacioId: string;
    severidad: 'AVISO' | 'CRITICA';
    titulo: string;
    mensaje: string;
    evidencia: Record<string, unknown>;
  }): Promise<void> {
    await this.db.pool.query(
      `INSERT INTO recomendacion (espacio_id, tipo, severidad, titulo, mensaje, evidencia, modelo_version)
       VALUES ($1, 'REDUCCION_GASTO', $2, $3, $4, $5::jsonb, 'reglas-v1')`,
      [datos.espacioId, datos.severidad, datos.titulo, datos.mensaje, JSON.stringify(datos.evidencia)],
    );
  }

  async listarRecomendaciones(espacioId: string): Promise<RecomendacionRow[]> {
    const r = await this.db.pool.query(
      `SELECT id, tipo, severidad, titulo, mensaje, evidencia,
              to_char(generada_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS generada_en
         FROM recomendacion
        WHERE espacio_id = $1 AND descartada_en IS NULL
        ORDER BY generada_en DESC`,
      [espacioId],
    );
    return r.rows;
  }

  async marcarVistas(espacioId: string): Promise<void> {
    await this.db.pool.query(
      `UPDATE recomendacion SET vista_en = now()
        WHERE espacio_id = $1 AND descartada_en IS NULL AND vista_en IS NULL`,
      [espacioId],
    );
  }

  async obtenerRecomendacionAccesible(usuarioId: string, id: string): Promise<{ id: string; espacio_id: string } | undefined> {
    const r = await this.db.pool.query(
      `SELECT r.id, r.espacio_id
         FROM recomendacion r
         JOIN espacio_financiero e ON e.id = r.espacio_id
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
        WHERE r.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, id],
    );
    return r.rows[0];
  }

  async descartar(id: string): Promise<void> {
    await this.db.pool.query(
      `UPDATE recomendacion SET descartada_en = now() WHERE id = $1`,
      [id],
    );
  }
}
