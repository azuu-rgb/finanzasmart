import { Injectable } from '@nestjs/common';
import { Db, DatabaseService } from '../../../common/db/database.service';

export interface UsuarioRow {
  id: string; correo: string; password_hash: string; estado: string;
  intentos_fallidos: number; bloqueado_hasta: Date | null; nombres: string; apellidos: string;
}
export interface TokenRow { id: string; token_hash: string; creado_en: Date; expira_en: Date; intentos: number; datos: any }

@Injectable()
export class AuthRepository {
  constructor(private readonly db: DatabaseService) {}

  async buscarPorCorreo(correo: string, db: Pick<Db, 'query'> = this.db.pool): Promise<UsuarioRow | undefined> {
    const r = await db.query(
      `SELECT u.id, u.correo, u.password_hash, u.estado, u.intentos_fallidos, u.bloqueado_hasta, p.nombres, p.apellidos
         FROM usuario u JOIN perfil_usuario p ON p.usuario_id = u.id
        WHERE lower(u.correo) = lower($1) AND u.eliminado_en IS NULL`, [correo]);
    return r.rows[0];
  }

  async buscarPorId(id: string): Promise<UsuarioRow | undefined> {
    const r = await this.db.pool.query(
      `SELECT u.id, u.correo, u.password_hash, u.estado, u.intentos_fallidos, u.bloqueado_hasta, p.nombres, p.apellidos
         FROM usuario u JOIN perfil_usuario p ON p.usuario_id = u.id WHERE u.id = $1 AND u.eliminado_en IS NULL`, [id]);
    return r.rows[0];
  }

  async crearUsuarioPendiente(db: Db, d: { correo: string; hash: string; nombres: string; apellidos: string; telefono: string | null }): Promise<string> {
    const u = await db.query(`INSERT INTO usuario (correo, password_hash) VALUES ($1, $2) RETURNING id`, [d.correo, d.hash]);
    const id = u.rows[0].id as string;
    await db.query(`INSERT INTO perfil_usuario (usuario_id, nombres, apellidos, telefono) VALUES ($1,$2,$3,$4)`,
      [id, d.nombres, d.apellidos, d.telefono]);
    return id;
  }

  async reemplazarPendiente(db: Db, id: string, d: { hash: string; nombres: string; apellidos: string; telefono: string | null }) {
    await db.query(`UPDATE usuario SET password_hash = $2, actualizado_en = now() WHERE id = $1`, [id, d.hash]);
    await db.query(`UPDATE perfil_usuario SET nombres=$2, apellidos=$3, telefono=$4, actualizado_en=now() WHERE usuario_id=$1`,
      [id, d.nombres, d.apellidos, d.telefono]);
  }

  /** Invalida cualquier código vigente y guarda el nuevo (solo hay uno vigente por usuario). */
  async emitirCodigo(db: Db, usuarioId: string, hash: string, minutos: number, datos: unknown) {
    await db.query(`UPDATE token_seguridad SET usado_en = now() WHERE usuario_id=$1 AND proposito='VERIFICAR_CORREO' AND usado_en IS NULL`, [usuarioId]);
    await db.query(
      `INSERT INTO token_seguridad (usuario_id, proposito, token_hash, expira_en, datos)
       VALUES ($1,'VERIFICAR_CORREO',$2, now() + make_interval(mins => $3), $4)`,
      [usuarioId, hash, minutos, JSON.stringify(datos ?? {})]);
  }

  async codigoVigente(usuarioId: string): Promise<TokenRow | undefined> {
    const r = await this.db.pool.query(
      `SELECT id, token_hash, creado_en, expira_en, intentos, datos FROM token_seguridad
        WHERE usuario_id=$1 AND proposito='VERIFICAR_CORREO' AND usado_en IS NULL`, [usuarioId]);
    return r.rows[0];
  }

  async ultimoCodigo(usuarioId: string): Promise<TokenRow | undefined> {
    const r = await this.db.pool.query(
      `SELECT id, token_hash, creado_en, expira_en, intentos, datos FROM token_seguridad
        WHERE usuario_id=$1 AND proposito='VERIFICAR_CORREO' ORDER BY creado_en DESC LIMIT 1`, [usuarioId]);
    return r.rows[0];
  }

  async sumarIntentoCodigo(tokenId: string): Promise<number> {
    const r = await this.db.pool.query(`UPDATE token_seguridad SET intentos = intentos + 1 WHERE id=$1 RETURNING intentos`, [tokenId]);
    return r.rows[0].intentos;
  }

  async consumirCodigo(db: Db, tokenId: string) {
    await db.query(`UPDATE token_seguridad SET usado_en = now() WHERE id=$1`, [tokenId]);
  }

  async activarUsuario(db: Db, id: string) {
    await db.query(`UPDATE usuario SET estado='ACTIVO', correo_verificado_en=now(), actualizado_en=now() WHERE id=$1`, [id]);
  }

  async crearEspacioPersonal(db: Db, usuarioId: string): Promise<string> {
    const e = await db.query(`INSERT INTO espacio_financiero (tipo, usuario_id) VALUES ('PERSONAL',$1) RETURNING id`, [usuarioId]);
    const id = e.rows[0].id as string;
    await db.query(`INSERT INTO cuenta_financiera (espacio_id, nombre, tipo, moneda_codigo) VALUES ($1,'Efectivo','EFECTIVO','MXN')`, [id]);
    await this.sembrarCategorias(db, id);
    return id;
  }

  async sembrarCategorias(db: Db, espacioId: string) {
    await db.query(
      `INSERT INTO categoria (espacio_id, nombre, tipo, es_predeterminada)
       VALUES
         ($1, 'Alimentación', 'GASTO', true),
         ($1, 'Transporte', 'GASTO', true),
         ($1, 'Vivienda', 'GASTO', true),
         ($1, 'Servicios', 'GASTO', true),
         ($1, 'Salud', 'GASTO', true),
         ($1, 'Educación', 'GASTO', true),
         ($1, 'Entretenimiento', 'GASTO', true),
         ($1, 'Ropa', 'GASTO', true),
         ($1, 'Otros gastos', 'GASTO', true),
         ($1, 'Salario', 'INGRESO', true),
         ($1, 'Otros ingresos', 'INGRESO', true)
       ON CONFLICT DO NOTHING`,
      [espacioId],
    );
  }

  async crearFamilia(db: Db, usuarioId: string, nombre: string, codigo: string, dias: number): Promise<{ familiaId: string; espacioId: string }> {
    const f = await db.query(
      `INSERT INTO familia (nombre, creada_por, codigo_union, codigo_union_expira_en)
       VALUES ($1,$2,$3, now() + make_interval(days => $4)) RETURNING id`, [nombre, usuarioId, codigo, dias]);
    const familiaId = f.rows[0].id as string;
    await db.query(`INSERT INTO miembro_familia (familia_id, usuario_id, rol_codigo) VALUES ($1,$2,'ADMIN')`, [familiaId, usuarioId]);
    const e = await db.query(`INSERT INTO espacio_financiero (tipo, familia_id) VALUES ('FAMILIAR',$1) RETURNING id`, [familiaId]);
    await db.query(`INSERT INTO cuenta_financiera (espacio_id, nombre, tipo, moneda_codigo) VALUES ($1,'Efectivo familiar','EFECTIVO','MXN')`, [e.rows[0].id]);
    await this.sembrarCategorias(db, e.rows[0].id as string);
    return { familiaId, espacioId: e.rows[0].id };
  }

  async familiaPorCodigo(codigo: string, db: Pick<Db, 'query'> = this.db.pool, bloquear = false) {
    const r = await db.query(
      `SELECT id, nombre, codigo_union_usos, codigo_union_max_usos, codigo_union_expira_en
         FROM familia WHERE codigo_union = $1 AND eliminada_en IS NULL ${bloquear ? 'FOR UPDATE' : ''}`, [codigo]);
    const f = r.rows[0];
    if (!f) return undefined;
    const vigente = f.codigo_union_expira_en > new Date() && f.codigo_union_usos < f.codigo_union_max_usos;
    return { id: f.id as string, nombre: f.nombre as string, vigente };
  }

  async unirAFamilia(db: Db, familiaId: string, usuarioId: string, rol: string) {
    await db.query(`INSERT INTO miembro_familia (familia_id, usuario_id, rol_codigo) VALUES ($1,$2,$3)`, [familiaId, usuarioId, rol]);
    await db.query(`UPDATE familia SET codigo_union_usos = codigo_union_usos + 1 WHERE id=$1`, [familiaId]);
  }

  async registrarFalloLogin(id: string, maxIntentos: number, bloqueoMin: number): Promise<{ bloqueado: boolean }> {
    const r = await this.db.pool.query(
      `UPDATE usuario SET
         intentos_fallidos = CASE WHEN intentos_fallidos + 1 >= $2 THEN 0 ELSE intentos_fallidos + 1 END,
         bloqueado_hasta   = CASE WHEN intentos_fallidos + 1 >= $2 THEN now() + make_interval(mins => $3) ELSE bloqueado_hasta END
       WHERE id=$1 RETURNING bloqueado_hasta > now() AS bloqueado`, [id, maxIntentos, bloqueoMin]);
    return { bloqueado: !!r.rows[0]?.bloqueado };
  }

  async registrarAccesoExitoso(db: Db, id: string) {
    await db.query(`UPDATE usuario SET intentos_fallidos=0, bloqueado_hasta=NULL, ultimo_acceso_en=now() WHERE id=$1`, [id]);
  }

  async auditar(db: Pick<Db, 'query'>, usuarioId: string | null, accion: 'LOGIN' | 'LOGIN_FALLIDO' | 'LOGOUT' | 'ACTUALIZAR' | 'CAMBIO_PASSWORD', ip: string | null, datos?: unknown) {
    await db.query(
      `INSERT INTO auditoria (usuario_id, entidad, entidad_id, accion, datos_despues, ip) VALUES ($1,'usuario',$1,$2,$3,$4)`,
      [usuarioId, accion, datos ? JSON.stringify(datos) : null, ip]);
  }

  async crearSesion(db: Db, usuarioId: string, hash: string, dias: number, dispositivo: string | null, ip: string | null): Promise<string> {
    const r = await db.query(
      `INSERT INTO sesion (usuario_id, token_hash, expira_en, dispositivo, ip) VALUES ($1,$2, now() + make_interval(days => $3), $4, $5) RETURNING id`,
      [usuarioId, hash, dias, dispositivo?.slice(0, 120) ?? null, ip]);
    return r.rows[0].id;
  }

  async sesionPorHash(hash: string) {
    const r = await this.db.pool.query(
      `SELECT s.id, s.usuario_id, s.expira_en, s.revocada_en, s.motivo_revocacion, u.estado FROM sesion s JOIN usuario u ON u.id = s.usuario_id WHERE s.token_hash=$1`, [hash]);
    return r.rows[0] as { id: string; usuario_id: string; expira_en: Date; revocada_en: Date | null; motivo_revocacion: string | null; estado: string } | undefined;
  }

  async revocarSesion(db: Pick<Db, 'query'>, id: string, motivo: 'ROTADA' | 'LOGOUT') {
    await db.query(`UPDATE sesion SET revocada_en = now(), motivo_revocacion = $2 WHERE id=$1 AND revocada_en IS NULL`, [id, motivo]);
  }

  async revocarSesionesDeUsuario(usuarioId: string) {
    await this.db.pool.query(`UPDATE sesion SET revocada_en = now(), motivo_revocacion = 'ROTADA' WHERE usuario_id=$1 AND revocada_en IS NULL`, [usuarioId]);
  }

  async contexto(usuarioId: string) {
    const u = await this.db.query(
      `SELECT u.id, u.correo, p.nombres, p.apellidos, p.telefono FROM usuario u JOIN perfil_usuario p ON p.usuario_id=u.id WHERE u.id=$1`, [usuarioId]);
    const espacios = await this.db.query(
      `SELECT e.id, e.tipo, e.moneda_codigo AS moneda, f.id AS familia_id, f.nombre AS familia_nombre, m.rol_codigo AS rol,
              CASE WHEN m.rol_codigo='ADMIN' THEN f.codigo_union END AS codigo_familia
         FROM espacio_financiero e
         LEFT JOIN familia f ON f.id = e.familia_id
         LEFT JOIN miembro_familia m ON m.familia_id = f.id AND m.usuario_id = $1 AND m.estado='ACTIVO'
        WHERE (e.tipo='PERSONAL' AND e.usuario_id=$1) OR (e.tipo='FAMILIAR' AND m.id IS NOT NULL)
        ORDER BY e.tipo`, [usuarioId]);
    return { usuario: u[0], espacios };
  }
}
