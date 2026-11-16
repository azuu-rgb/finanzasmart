import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface FamiliaAcceso {
  id: string;
  nombre: string;
  miRol: string;
  puedeInvitar: boolean;
}

export interface InvitacionRow {
  id: string;
  familia_id: string;
  familia: string;
  correo_invitado: string;
  rol_codigo: string;
  token_hash: string;
  estado: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'EXPIRADA' | 'CANCELADA';
  expira_en: Date;
}

@Injectable()
export class FamiliasRepository {
  constructor(private readonly db: DatabaseService) {}

  async bloquearUsuario(db: Db, usuarioId: string): Promise<void> {
    await db.query('SELECT id FROM usuario WHERE id = $1 FOR UPDATE', [usuarioId]);
  }

  async yaEsAdminActivo(db: Pick<Db, 'query'>, usuarioId: string): Promise<boolean> {
    const r = await db.query(
      `SELECT 1
         FROM miembro_familia m
         JOIN familia f ON f.id = m.familia_id
        WHERE m.usuario_id = $1 AND m.estado = 'ACTIVO' AND m.rol_codigo = 'ADMIN'
          AND f.eliminada_en IS NULL
        LIMIT 1`,
      [usuarioId],
    );
    return (r.rowCount ?? 0) > 0;
  }

  async buscarFamilia(usuarioId: string, familiaId: string, db: Pick<Db, 'query'> = this.db.pool): Promise<FamiliaAcceso | undefined> {
    const r = await db.query(
      `SELECT f.id, f.nombre, m.rol_codigo AS mi_rol,
              EXISTS (
                SELECT 1 FROM rol_permiso rp
                 WHERE rp.rol_codigo = m.rol_codigo AND rp.permiso_codigo = 'FAMILIA_INVITAR'
              ) AS puede_invitar
         FROM familia f
         JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado = 'ACTIVO'
        WHERE f.id = $2 AND f.eliminada_en IS NULL`,
      [usuarioId, familiaId],
    );
    const row = r.rows[0];
    return row && {
      id: row.id,
      nombre: row.nombre,
      miRol: row.mi_rol,
      puedeInvitar: row.puede_invitar,
    };
  }

  async miembros(familiaId: string) {
    const r = await this.db.pool.query(
      `SELECT u.id AS usuario_id, p.nombres, p.apellidos, m.rol_codigo, m.unido_en
         FROM miembro_familia m
         JOIN usuario u ON u.id = m.usuario_id
         JOIN perfil_usuario p ON p.usuario_id = u.id
        WHERE m.familia_id = $1 AND m.estado = 'ACTIVO'
        ORDER BY m.unido_en, p.apellidos, p.nombres`,
      [familiaId],
    );
    return r.rows;
  }

  async invitacionesPendientes(familiaId: string) {
    const r = await this.db.pool.query(
      `SELECT id, correo_invitado, rol_codigo, creada_en, expira_en
         FROM invitacion_familia
        WHERE familia_id = $1 AND estado = 'PENDIENTE' AND expira_en > now()
        ORDER BY creada_en DESC`,
      [familiaId],
    );
    return r.rows;
  }

  async correoEsMiembroActivo(db: Pick<Db, 'query'>, familiaId: string, correo: string): Promise<boolean> {
    const r = await db.query(
      `SELECT 1
         FROM miembro_familia m
         JOIN usuario u ON u.id = m.usuario_id
        WHERE m.familia_id = $1 AND m.estado = 'ACTIVO' AND lower(u.correo) = lower($2)
        LIMIT 1`,
      [familiaId, correo],
    );
    return (r.rowCount ?? 0) > 0;
  }

  async expirarPendientePorCorreo(db: Pick<Db, 'query'>, familiaId: string, correo: string): Promise<void> {
    await db.query(
      `UPDATE invitacion_familia
          SET estado = 'EXPIRADA', respondida_en = now()
        WHERE familia_id = $1 AND lower(correo_invitado) = lower($2)
          AND estado = 'PENDIENTE' AND expira_en <= now()`,
      [familiaId, correo],
    );
  }

  async crearInvitacion(db: Db, datos: {
    familiaId: string;
    correo: string;
    rol: 'EDITOR' | 'LECTOR';
    tokenHash: string;
    usuarioId: string;
    dias: number;
  }) {
    const r = await db.query(
      `INSERT INTO invitacion_familia (familia_id, correo_invitado, rol_codigo, token_hash, invitada_por, expira_en)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6))
       RETURNING id, correo_invitado, rol_codigo, expira_en`,
      [datos.familiaId, datos.correo, datos.rol, datos.tokenHash, datos.usuarioId, datos.dias],
    );
    return r.rows[0];
  }

  async nombreInvitador(db: Pick<Db, 'query'>, usuarioId: string): Promise<string> {
    const r = await db.query(
      `SELECT nombres, apellidos FROM perfil_usuario WHERE usuario_id = $1`,
      [usuarioId],
    );
    return `${r.rows[0]?.nombres ?? ''} ${r.rows[0]?.apellidos ?? ''}`.trim();
  }

  async cancelarInvitacion(db: Db, familiaId: string, invitacionId: string): Promise<boolean> {
    const r = await db.query(
      `UPDATE invitacion_familia
          SET estado = 'CANCELADA', respondida_en = now()
        WHERE id = $1 AND familia_id = $2 AND estado = 'PENDIENTE'
        RETURNING id`,
      [invitacionId, familiaId],
    );
    return r.rowCount === 1;
  }

  async invitacionPorHash(
    db: Pick<Db, 'query'>,
    tokenHash: string,
    bloquear = false,
  ): Promise<InvitacionRow | undefined> {
    const r = await db.query(
      `SELECT i.id, i.familia_id, f.nombre AS familia, i.correo_invitado, i.rol_codigo,
              i.token_hash, i.estado, i.expira_en
         FROM invitacion_familia i
         JOIN familia f ON f.id = i.familia_id
        WHERE i.token_hash = $1 AND f.eliminada_en IS NULL
        ${bloquear ? 'FOR UPDATE OF i' : ''}`,
      [tokenHash],
    );
    return r.rows[0];
  }

  async actualizarEstado(db: Pick<Db, 'query'>, id: string, estado: 'EXPIRADA' | 'ACEPTADA'): Promise<void> {
    await db.query(
      `UPDATE invitacion_familia SET estado = $2, respondida_en = now() WHERE id = $1`,
      [id, estado],
    );
  }

  async correoUsuario(db: Pick<Db, 'query'>, usuarioId: string): Promise<string | undefined> {
    const r = await db.query(`SELECT correo FROM usuario WHERE id = $1 AND eliminado_en IS NULL`, [usuarioId]);
    return r.rows[0]?.correo;
  }

  async unirMiembro(db: Db, familiaId: string, usuarioId: string, rol: string): Promise<void> {
    await db.query(
      `INSERT INTO miembro_familia (familia_id, usuario_id, rol_codigo)
       VALUES ($1, $2, $3)
       ON CONFLICT (familia_id, usuario_id) DO UPDATE
         SET rol_codigo = EXCLUDED.rol_codigo, estado = 'ACTIVO', removido_en = NULL, unido_en = now()`,
      [familiaId, usuarioId, rol],
    );
  }
}
