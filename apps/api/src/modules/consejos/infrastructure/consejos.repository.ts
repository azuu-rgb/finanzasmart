import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';
import { Consejo, DatosFinancieros } from '../domain/consejos';

export interface EspacioConsejos {
  id: string;
  tipo: 'PERSONAL' | 'FAMILIAR';
  monedaCodigo: string;
  puedeVerTodos: boolean;
}

const n = (valor: unknown) => Number(valor ?? 0);

@Injectable()
export class ConsejosRepository {
  constructor(private readonly db: DatabaseService) {}

  /** Mismo criterio que reportes y análisis: en familia, sin MOVIMIENTO_VER_TODOS solo se ven los propios. */
  async espacioAccesible(usuarioId: string, espacioId: string): Promise<EspacioConsejos | undefined> {
    const r = await this.db.pool.query(
      `SELECT e.id, e.tipo, e.moneda_codigo,
              (e.tipo = 'PERSONAL' OR rp.permiso_codigo IS NOT NULL) AS puede_ver_todos
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
         LEFT JOIN rol_permiso rp ON rp.rol_codigo = m.rol_codigo AND rp.permiso_codigo = 'MOVIMIENTO_VER_TODOS'
        WHERE e.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, espacioId],
    );
    const e = r.rows[0];
    return e && { id: e.id, tipo: e.tipo, monedaCodigo: e.moneda_codigo, puedeVerTodos: e.puede_ver_todos };
  }

  /** Resumen de los últimos 3 meses (hasta `hoy`). Solo totales y nombres de categorías y metas. */
  async datos(espacio: EspacioConsejos, hoy: string, soloPropios: boolean, usuarioId: string): Promise<DatosFinancieros> {
    const filtro = [espacio.id, hoy, soloPropios, usuarioId];
    const rango = `m.espacio_id = $1 AND m.eliminado_en IS NULL
      AND m.fecha_operacion >= (date_trunc('month', $2::date) - interval '2 months')::date
      AND m.fecha_operacion <= $2::date
      AND (NOT $3::boolean OR m.registrado_por = $4::uuid)`;
    const [porMes, porCategoria, presupuestos, metas] = await Promise.all([
      this.db.pool.query(
        `SELECT to_char(date_trunc('month', m.fecha_operacion), 'YYYY-MM') AS mes, m.tipo, SUM(m.monto) AS total
           FROM movimiento m WHERE ${rango} AND m.tipo IN ('INGRESO','GASTO')
          GROUP BY 1, 2`, filtro),
      this.db.pool.query(
        `SELECT COALESCE(c.nombre, 'Sin categoría') AS categoria,
                SUM(CASE WHEN m.fecha_operacion >= date_trunc('month', $2::date)::date THEN m.monto ELSE 0 END) AS mes_actual,
                SUM(CASE WHEN m.fecha_operacion <  date_trunc('month', $2::date)::date THEN m.monto ELSE 0 END) / 2.0 AS promedio_anteriores
           FROM movimiento m LEFT JOIN categoria c ON c.id = m.categoria_id
          WHERE ${rango} AND m.tipo = 'GASTO'
          GROUP BY 1
          ORDER BY mes_actual DESC, promedio_anteriores DESC
          LIMIT 8`, filtro),
      this.db.pool.query(
        `SELECT COALESCE(c.nombre, 'General') AS categoria, v.limite, v.gastado, v.porcentaje_consumo, v.umbral_alerta_pct
           FROM v_consumo_presupuesto v
           JOIN presupuesto p ON p.id = v.presupuesto_id AND p.activo
           LEFT JOIN categoria c ON c.id = v.categoria_id
          WHERE v.espacio_id = $1 AND v.periodo_inicio = date_trunc('month', $2::date)::date
          ORDER BY v.porcentaje_consumo DESC`, [espacio.id, hoy]),
      this.db.pool.query(
        `SELECT g.nombre, g.monto_objetivo, p.aportado, to_char(g.fecha_limite, 'YYYY-MM-DD') AS fecha_limite
           FROM meta_ahorro g JOIN v_progreso_meta p ON p.meta_id = g.id
          WHERE g.espacio_id = $1 AND g.estado = 'ACTIVA' AND g.eliminada_en IS NULL
          ORDER BY g.fecha_limite NULLS LAST, g.creada_en`, [espacio.id]),
    ]);

    const meses = [2, 1, 0].map((atras) => {
      const [anio, mes] = hoy.split('-').map(Number);
      const fecha = new Date(Date.UTC(anio, mes - 1 - atras, 1));
      const clave = fecha.toISOString().slice(0, 7);
      const total = (tipo: string) => n(porMes.rows.find((f) => f.mes === clave && f.tipo === tipo)?.total);
      return { mes: clave, ingresos: total('INGRESO'), gastos: total('GASTO') };
    });

    return {
      moneda: espacio.monedaCodigo,
      hoy,
      alcance: soloPropios ? 'SOLO_PROPIOS' : 'ESPACIO',
      meses,
      gastoPorCategoria: porCategoria.rows.map((f) => ({
        categoria: f.categoria, mesActual: n(f.mes_actual), promedioMesesAnteriores: Math.round(n(f.promedio_anteriores) * 100) / 100,
      })),
      presupuestos: presupuestos.rows.map((f) => ({
        categoria: f.categoria, limite: n(f.limite), gastado: n(f.gastado), porcentajeConsumo: n(f.porcentaje_consumo), umbral: f.umbral_alerta_pct,
      })),
      metas: metas.rows.map((f) => ({
        nombre: f.nombre, objetivo: n(f.monto_objetivo), aportado: n(f.aportado), fechaLimite: f.fecha_limite,
      })),
    };
  }

  async consejosDelDia(espacioId: string, usuarioId: string | null, fecha: string) {
    const r = await this.db.pool.query(
      `SELECT modelo, consejos, generado_en FROM consejo_ia
        WHERE espacio_id = $1 AND usuario_id IS NOT DISTINCT FROM $2::uuid AND fecha = $3::date`,
      [espacioId, usuarioId, fecha],
    );
    const fila = r.rows[0];
    return fila && { modelo: fila.modelo as string, consejos: fila.consejos as Consejo[], generadoEn: fila.generado_en as Date };
  }

  async guardarConsejos(db: Db, datos: { espacioId: string; usuarioId: string | null; fecha: string; modelo: string; consejos: Consejo[] }) {
    await db.query(
      `INSERT INTO consejo_ia (espacio_id, usuario_id, fecha, modelo, consejos)
       VALUES ($1, $2, $3::date, $4, $5::jsonb)
       ON CONFLICT (espacio_id, COALESCE(usuario_id, '00000000-0000-0000-0000-000000000000'::uuid), fecha) DO NOTHING`,
      [datos.espacioId, datos.usuarioId, datos.fecha, datos.modelo, JSON.stringify(datos.consejos)],
    );
  }
}
