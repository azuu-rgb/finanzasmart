import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface PerfilVista {
  correo: string; nombres: string; apellidos: string; telefono: string | null; monedaCodigo: string;
}

@Injectable()
export class PerfilRepository {
  constructor(private readonly db: DatabaseService) {}

  async obtener(usuarioId: string, db: Pick<Db, 'query'> = this.db.pool): Promise<PerfilVista | undefined> {
    const r = await db.query(
      `SELECT u.correo, p.nombres, p.apellidos, p.telefono, COALESCE(pr.moneda_codigo, 'MXN') AS moneda_codigo
         FROM usuario u
         JOIN perfil_usuario p ON p.usuario_id = u.id
         LEFT JOIN preferencia_usuario pr ON pr.usuario_id = u.id
        WHERE u.id = $1 AND u.eliminado_en IS NULL`, [usuarioId]);
    const f = r.rows[0];
    return f && { correo: f.correo, nombres: f.nombres, apellidos: f.apellidos, telefono: f.telefono, monedaCodigo: f.moneda_codigo };
  }

  async monedaActiva(codigo: string): Promise<boolean> {
    const r = await this.db.pool.query(`SELECT 1 FROM moneda WHERE codigo = $1 AND activa`, [codigo]);
    return r.rowCount === 1;
  }

  /** Solo cambia los campos que llegan (COALESCE conserva el valor actual). */
  async actualizarPerfil(db: Db, usuarioId: string, d: { nombres?: string; apellidos?: string; telefono?: string }) {
    await db.query(
      `UPDATE perfil_usuario SET nombres = COALESCE($2, nombres), apellidos = COALESCE($3, apellidos),
              telefono = COALESCE($4, telefono), actualizado_en = now() WHERE usuario_id = $1`,
      [usuarioId, d.nombres ?? null, d.apellidos ?? null, d.telefono ?? null]);
  }

  /** La fila de preferencias no se crea al registrarse: se crea la primera vez que se guarda una. */
  async guardarMoneda(db: Db, usuarioId: string, moneda: string) {
    await db.query(
      `INSERT INTO preferencia_usuario (usuario_id, moneda_codigo) VALUES ($1, $2)
       ON CONFLICT (usuario_id) DO UPDATE SET moneda_codigo = EXCLUDED.moneda_codigo, actualizado_en = now()`,
      [usuarioId, moneda]);
  }

  async guardarHash(db: Db, usuarioId: string, hash: string) {
    await db.query(`UPDATE usuario SET password_hash = $2, actualizado_en = now() WHERE id = $1`, [usuarioId, hash]);
  }

  /** Cierra todas las sesiones del usuario menos la que hace el cambio. */
  async revocarOtrasSesiones(db: Db, usuarioId: string, sesionActualId: string | undefined) {
    await db.query(
      `UPDATE sesion SET revocada_en = now(), motivo_revocacion = 'CAMBIO_PASSWORD'
        WHERE usuario_id = $1 AND revocada_en IS NULL AND ($2::uuid IS NULL OR id <> $2::uuid)`,
      [usuarioId, sesionActualId ?? null]);
  }
}
