import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface EspacioMov {
  id: string;
  tipo: 'PERSONAL' | 'FAMILIAR';
  monedaCodigo: string;
  puedeCrear: boolean;
  puedeEditarPropio: boolean;
  puedeEditarTodos: boolean;
  puedeVer: boolean;
}

export interface MovimientoRow {
  id: string;
  espacio_id: string;
  tipo: 'INGRESO' | 'GASTO' | 'TRANSFERENCIA';
  monto: string | number;
  moneda_codigo: string;
  fecha_operacion: string;
  descripcion: string | null;
  notas: string | null;
  categoria_id: string | null;
  categoria_nombre: string | null;
  cuenta_origen_id: string | null;
  cuenta_destino_id: string | null;
  cuenta_nombre: string | null;
  registrado_por: string;
  integrante: string | null;
  version: number;
  creado_en: string;
  actualizado_en: string;
}

export interface MovimientoEstado {
  id: string;
  espacio_id: string;
  tipo: 'INGRESO' | 'GASTO' | 'TRANSFERENCIA';
  version: number;
  registrado_por: string;
  eliminado: boolean;
}

@Injectable()
export class MovimientosRepository {
  constructor(private readonly db: DatabaseService) {}

  async espacioAccesible(
    usuarioId: string,
    espacioId: string,
    db: Pick<Db, 'query'> = this.db.pool,
  ): Promise<EspacioMov | undefined> {
    const r = await db.query(
      `SELECT e.id, e.tipo, e.moneda_codigo,
              (e.tipo = 'PERSONAL' OR rp_crear.permiso_codigo IS NOT NULL) AS puede_crear,
              (e.tipo = 'PERSONAL' OR rp_propio.permiso_codigo IS NOT NULL) AS puede_editar_propio,
              (e.tipo = 'PERSONAL' OR rp_todos.permiso_codigo IS NOT NULL) AS puede_editar_todos,
              (e.tipo = 'PERSONAL' OR rp_ver.permiso_codigo IS NOT NULL) AS puede_ver
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id AND f.eliminada_en IS NULL
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
         LEFT JOIN rol_permiso rp_crear ON rp_crear.rol_codigo = m.rol_codigo AND rp_crear.permiso_codigo = 'MOVIMIENTO_CREAR'
         LEFT JOIN rol_permiso rp_propio ON rp_propio.rol_codigo = m.rol_codigo AND rp_propio.permiso_codigo = 'MOVIMIENTO_EDITAR_PROPIO'
         LEFT JOIN rol_permiso rp_todos ON rp_todos.rol_codigo = m.rol_codigo AND rp_todos.permiso_codigo = 'MOVIMIENTO_EDITAR_TODOS'
         LEFT JOIN rol_permiso rp_ver ON rp_ver.rol_codigo = m.rol_codigo AND rp_ver.permiso_codigo = 'MOVIMIENTO_VER_TODOS'
        WHERE e.id = $2
          AND ((e.tipo = 'PERSONAL' AND e.usuario_id = $1)
            OR (e.tipo = 'FAMILIAR' AND m.id IS NOT NULL))`,
      [usuarioId, espacioId],
    );
    const e = r.rows[0];
    return e && {
      id: e.id,
      tipo: e.tipo,
      monedaCodigo: e.moneda_codigo,
      puedeCrear: e.puede_crear,
      puedeEditarPropio: e.puede_editar_propio,
      puedeEditarTodos: e.puede_editar_todos,
      puedeVer: e.puede_ver,
    };
  }

  async categoriaExiste(
    db: Pick<Db, 'query'>,
    espacioId: string,
    categoriaId: string,
    tipo: 'GASTO' | 'INGRESO',
  ): Promise<boolean> {
    const r = await db.query(
      `SELECT 1 FROM categoria
        WHERE id = $1 AND espacio_id = $2 AND tipo = $3 AND activa`,
      [categoriaId, espacioId, tipo],
    );
    return r.rowCount === 1;
  }

  async cuentaExiste(
    db: Pick<Db, 'query'>,
    espacioId: string,
    cuentaId: string,
    monedaCodigo: string,
  ): Promise<boolean> {
    const r = await db.query(
      `SELECT 1 FROM cuenta_financiera
        WHERE id = $1 AND espacio_id = $2 AND moneda_codigo = $3 AND activa AND archivada_en IS NULL`,
      [cuentaId, espacioId, monedaCodigo],
    );
    return r.rowCount === 1;
  }

  async crear(db: Db, datos: {
    espacioId: string;
    tipo: 'GASTO' | 'INGRESO';
    monto: number;
    monedaCodigo: string;
    fechaOperacion: string;
    descripcion?: string;
    notas?: string;
    categoriaId: string;
    cuentaId: string;
    usuarioId: string;
  }): Promise<string> {
    const cuentaOrigenId = datos.tipo === 'GASTO' ? datos.cuentaId : null;
    const cuentaDestinoId = datos.tipo === 'INGRESO' ? datos.cuentaId : null;
    const r = await db.query(
      `INSERT INTO movimiento
         (espacio_id, tipo, monto, moneda_codigo, fecha_operacion, descripcion, notas,
          categoria_id, cuenta_origen_id, cuenta_destino_id, registrado_por)
       VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        datos.espacioId, datos.tipo, datos.monto, datos.monedaCodigo, datos.fechaOperacion,
        datos.descripcion ?? null, datos.notas ?? null, datos.categoriaId,
        cuentaOrigenId, cuentaDestinoId, datos.usuarioId,
      ],
    );
    return r.rows[0].id as string;
  }

  async listar(espacioId: string, filtros: {
    categoria?: string;
    tipo?: 'GASTO' | 'INGRESO';
    cuenta?: string;
    desde?: string;
    hasta?: string;
    pagina: number;
    limite: number;
    soloPropios: boolean;
    usuarioId: string;
  }): Promise<{ items: MovimientoRow[]; total: number }> {
    const offset = (filtros.pagina - 1) * filtros.limite;
    const fromWhere = `
        FROM movimiento m
        LEFT JOIN categoria c ON c.id = m.categoria_id
        LEFT JOIN cuenta_financiera cu ON cu.id = COALESCE(m.cuenta_origen_id, m.cuenta_destino_id)
        LEFT JOIN perfil_usuario p ON p.usuario_id = m.registrado_por
       WHERE m.espacio_id = $1
         AND m.eliminado_en IS NULL
         AND ($2::uuid IS NULL OR m.categoria_id = $2::uuid)
         AND ($3::text IS NULL OR m.tipo = $3::text)
         AND ($4::uuid IS NULL OR m.cuenta_origen_id = $4::uuid OR m.cuenta_destino_id = $4::uuid)
         AND ($5::date IS NULL OR m.fecha_operacion >= $5::date)
         AND ($6::date IS NULL OR m.fecha_operacion <= $6::date)
         AND (NOT $7::boolean OR m.registrado_por = $8::uuid)`;
    const filtrosParams = [
      espacioId,
      filtros.categoria ?? null,
      filtros.tipo ?? null,
      filtros.cuenta ?? null,
      filtros.desde ?? null,
      filtros.hasta ?? null,
      filtros.soloPropios,
      filtros.usuarioId,
    ];
    const totalR = await this.db.pool.query(`SELECT count(*)::int AS total ${fromWhere}`, filtrosParams);
    const r = await this.db.pool.query(
      `SELECT m.id, m.espacio_id, m.tipo, m.monto, m.moneda_codigo,
              to_char(m.fecha_operacion, 'YYYY-MM-DD') AS fecha_operacion,
              m.descripcion, m.notas, m.categoria_id, c.nombre AS categoria_nombre,
              m.cuenta_origen_id, m.cuenta_destino_id, cu.nombre AS cuenta_nombre,
              m.registrado_por, concat_ws(' ', p.nombres, p.apellidos) AS integrante,
              m.version,
              to_char(m.creado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creado_en,
              to_char(m.actualizado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS actualizado_en
         ${fromWhere}
        ORDER BY m.fecha_operacion DESC, m.id DESC
        LIMIT $9 OFFSET $10`,
      [...filtrosParams, filtros.limite, offset],
    );
    return { items: r.rows, total: totalR.rows[0].total as number };
  }

  async obtenerEstado(db: Pick<Db, 'query'>, id: string): Promise<MovimientoEstado | undefined> {
    const r = await db.query(
      `SELECT id, espacio_id, tipo, version, registrado_por, (eliminado_en IS NOT NULL) AS eliminado
         FROM movimiento WHERE id = $1`,
      [id],
    );
    return r.rows[0];
  }

  async actualizar(db: Db, id: string, version: number, cambios: {
    tipo: 'INGRESO' | 'GASTO';
    monto?: number;
    categoriaId?: string;
    cuentaId?: string;
    fechaOperacion?: string;
    descripcion?: string;
    notas?: string;
  }): Promise<boolean> {
    const r = await db.query(
      `UPDATE movimiento
          SET monto = CASE WHEN $3::boolean THEN $4 ELSE monto END,
              categoria_id = CASE WHEN $5::boolean THEN $6::uuid ELSE categoria_id END,
              cuenta_origen_id = CASE WHEN $7::boolean THEN $8::uuid ELSE cuenta_origen_id END,
              cuenta_destino_id = CASE WHEN $9::boolean THEN $10::uuid ELSE cuenta_destino_id END,
              fecha_operacion = CASE WHEN $11::boolean THEN $12::date ELSE fecha_operacion END,
              descripcion = CASE WHEN $13::boolean THEN $14 ELSE descripcion END,
              notas = CASE WHEN $15::boolean THEN $16 ELSE notas END
        WHERE id = $1 AND version = $2 AND eliminado_en IS NULL`,
      [
        id, version,
        cambios.monto !== undefined, cambios.monto ?? null,
        cambios.categoriaId !== undefined, cambios.categoriaId ?? null,
        cambios.tipo === 'GASTO' && cambios.cuentaId !== undefined,
        cambios.tipo === 'GASTO' ? (cambios.cuentaId ?? null) : null,
        cambios.tipo === 'INGRESO' && cambios.cuentaId !== undefined,
        cambios.tipo === 'INGRESO' ? (cambios.cuentaId ?? null) : null,
        cambios.fechaOperacion !== undefined, cambios.fechaOperacion ?? null,
        cambios.descripcion !== undefined, cambios.descripcion ?? null,
        cambios.notas !== undefined, cambios.notas ?? null,
      ],
    );
    return r.rowCount === 1;
  }

  async eliminar(db: Db, id: string, usuarioId: string): Promise<boolean> {
    const r = await db.query(
      `UPDATE movimiento
          SET eliminado_en = now(), eliminado_por = $2
        WHERE id = $1 AND eliminado_en IS NULL`,
      [id, usuarioId],
    );
    return r.rowCount === 1;
  }

  async obtener(db: Pick<Db, 'query'>, id: string): Promise<MovimientoRow | undefined> {
    const r = await db.query(
      `SELECT m.id, m.espacio_id, m.tipo, m.monto, m.moneda_codigo,
              to_char(m.fecha_operacion, 'YYYY-MM-DD') AS fecha_operacion,
              m.descripcion, m.notas, m.categoria_id, c.nombre AS categoria_nombre,
              m.cuenta_origen_id, m.cuenta_destino_id, cu.nombre AS cuenta_nombre,
              m.registrado_por, concat_ws(' ', p.nombres, p.apellidos) AS integrante,
              m.version,
              to_char(m.creado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS creado_en,
              to_char(m.actualizado_en AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS actualizado_en
         FROM movimiento m
         LEFT JOIN categoria c ON c.id = m.categoria_id
         LEFT JOIN cuenta_financiera cu ON cu.id = COALESCE(m.cuenta_origen_id, m.cuenta_destino_id)
         LEFT JOIN perfil_usuario p ON p.usuario_id = m.registrado_por
        WHERE m.id = $1 AND m.eliminado_en IS NULL`,
      [id],
    );
    return r.rows[0];
  }

  async saldoCuenta(db: Pick<Db, 'query'>, cuentaId: string): Promise<number> {
    const r = await db.query(
      `SELECT COALESCE(saldo_actual, 0) AS saldo FROM v_saldo_cuenta WHERE cuenta_id = $1`,
      [cuentaId],
    );
    return Number(r.rows[0]?.saldo ?? 0);
  }
}
