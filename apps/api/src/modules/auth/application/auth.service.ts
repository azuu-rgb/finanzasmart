import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import { DatabaseService, ENV } from '../../../common/db/database.service';
import { Mailer } from '../../../common/mail/mailer';
import { Env } from '../../../config/env';
import {
  generarCodigoFamilia, generarCodigoVerificacion, hashCodigo, iguales, normalizarCodigoFamilia,
} from '../domain/codigos';
import {
  ACCESS_TTL_SEG, BLOQUEO_MINUTOS, CODIGO_MAX_INTENTOS, CODIGO_VIGENCIA_MIN, FAMILIA_CODIGO_DIAS,
  MAX_INTENTOS_LOGIN, REENVIO_ESPERA_SEG, REFRESH_TTL_DIAS, normalizarTelefono,
} from '../domain/politicas';
import { AuthRepository, UsuarioRow } from '../infrastructure/auth.repository';
import { PasswordHasher } from '../infrastructure/password-hasher';
import { LoginDto, RegistroDto, VerificarDto } from './dto';
import { ErrorNegocio } from './errores';

export interface Meta { ip: string | null; dispositivo: string | null }
export interface SesionEmitida {
  accessToken: string; expiresIn: number; refreshToken: string;
  usuario: { id: string; correo: string; nombres: string; apellidos: string };
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  private readonly log = new Logger(AuthService.name);
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly db: DatabaseService,
    private readonly repo: AuthRepository,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly mailer: Mailer,
  ) {}

  // ───────────────────────── Registro ─────────────────────────
  async registrar(dto: RegistroDto) {
    const telefono = normalizarTelefono(dto.telefono);
    if (!telefono) throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'TELEFONO_INVALIDO', 'El teléfono no es válido');
    if (dto.plan === 'INDIVIDUAL' && (dto.codigoFamilia || dto.nombreFamilia))
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'PLAN_INCOHERENTE', 'Los datos de familia solo aplican al plan FAMILIAR');
    if (dto.codigoFamilia && dto.nombreFamilia)
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'PLAN_INCOHERENTE', 'Indica el nombre de una familia nueva o el código de una existente, no ambos');

    let codigoFamilia: string | undefined;
    if (dto.codigoFamilia) {
      codigoFamilia = normalizarCodigoFamilia(dto.codigoFamilia);
      const f = await this.repo.familiaPorCodigo(codigoFamilia);
      if (!f?.vigente) throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'CODIGO_FAMILIA_INVALIDO', 'El código de familia no es válido o ya venció');
    }

    const existente = await this.repo.buscarPorCorreo(dto.correo);
    if (existente && existente.estado !== 'PENDIENTE')
      throw new ErrorNegocio(HttpStatus.CONFLICT, 'CORREO_REGISTRADO', 'Ya existe una cuenta con ese correo. Inicia sesión o recupera tu contraseña');

    const hash = await this.hasher.hash(dto.password);
    const codigo = generarCodigoVerificacion();
    const datos = {
      plan: dto.plan,
      codigoFamilia,
      nombreFamilia: dto.plan === 'FAMILIAR' && !codigoFamilia ? (dto.nombreFamilia ?? `Familia ${dto.apellidos}`) : undefined,
    };
    const usuarioId = await this.db.tx(async (db) => {
      let id: string;
      if (existente) { // cuenta sin verificar: se reemplazan sus datos y se emite un código nuevo
        id = existente.id;
        await this.repo.reemplazarPendiente(db, id, { hash, nombres: dto.nombres, apellidos: dto.apellidos, telefono });
      } else {
        id = await this.repo.crearUsuarioPendiente(db, { correo: dto.correo, hash, nombres: dto.nombres, apellidos: dto.apellidos, telefono });
      }
      await this.repo.emitirCodigo(db, id, hashCodigo(this.env.codePepper, id, codigo), CODIGO_VIGENCIA_MIN, datos);
      return id;
    });
    void usuarioId;
    await this.enviarCodigo(dto.correo, dto.nombres, codigo);
    return { mensaje: 'Te enviamos un código de verificación a tu correo', correo: dto.correo, vigenciaMinutos: CODIGO_VIGENCIA_MIN };
  }

  async reenviarCodigo(correo: string) {
    const generica = { mensaje: 'Si la cuenta está pendiente de verificación, te enviamos un nuevo código' };
    const u = await this.repo.buscarPorCorreo(correo);
    if (!u || u.estado !== 'PENDIENTE') return generica;
    const ultimo = await this.repo.ultimoCodigo(u.id);
    if (ultimo && Date.now() - ultimo.creado_en.getTime() < REENVIO_ESPERA_SEG * 1000) return generica;
    const codigo = generarCodigoVerificacion();
    await this.db.tx((db) => this.repo.emitirCodigo(db, u.id, hashCodigo(this.env.codePepper, u.id, codigo), CODIGO_VIGENCIA_MIN, ultimo?.datos));
    await this.enviarCodigo(u.correo, u.nombres, codigo);
    return generica;
  }

  // ───────────────────────── Verificación ─────────────────────────
  async verificar(dto: VerificarDto, meta: Meta) {
    const invalido = () => new ErrorNegocio(HttpStatus.BAD_REQUEST, 'CODIGO_INVALIDO', 'El código no es correcto');
    const u = await this.repo.buscarPorCorreo(dto.correo);
    if (!u || u.estado !== 'PENDIENTE') throw invalido();
    const t = await this.repo.codigoVigente(u.id);
    if (!t) throw invalido();
    if (t.expira_en <= new Date()) throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'CODIGO_EXPIRADO', 'El código venció. Solicita uno nuevo');
    if (t.intentos >= CODIGO_MAX_INTENTOS)
      throw new ErrorNegocio(HttpStatus.TOO_MANY_REQUESTS, 'CODIGO_BLOQUEADO', 'Demasiados intentos. Solicita un código nuevo');
    if (!iguales(t.token_hash, hashCodigo(this.env.codePepper, u.id, dto.codigo))) {
      const n = await this.repo.sumarIntentoCodigo(t.id);
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'CODIGO_INVALIDO', 'El código no es correcto', { intentosRestantes: Math.max(0, CODIGO_MAX_INTENTOS - n) });
    }

    const datos = t.datos ?? {};
    let avisoFamilia: string | undefined;
    const sesion = await this.db.tx(async (db) => {
      await this.repo.consumirCodigo(db, t.id);
      await this.repo.activarUsuario(db, u.id);
      await this.repo.crearEspacioPersonal(db, u.id);
      if (datos.plan === 'FAMILIAR') {
        if (datos.codigoFamilia) {
          const f = await this.repo.familiaPorCodigo(datos.codigoFamilia, db, true);
          if (f?.vigente) await this.repo.unirAFamilia(db, f.id, u.id, 'EDITOR');
          else avisoFamilia = 'CODIGO_FAMILIA_INVALIDO'; // la cuenta se activa igual; podrá unirse después
        } else {
          await this.repo.crearFamilia(db, u.id, datos.nombreFamilia ?? `Familia ${u.apellidos}`, generarCodigoFamilia(), FAMILIA_CODIGO_DIAS);
        }
      }
      await this.repo.registrarAccesoExitoso(db, u.id);
      await this.repo.auditar(db, u.id, 'LOGIN', meta.ip, { origen: 'verificacion_correo' });
      return this.emitirSesion(db, u, meta);
    }, u.id);
    return { ...sesion, contexto: await this.repo.contexto(u.id), avisoFamilia };
  }

  // ───────────────────────── Login ─────────────────────────
  async login(dto: LoginDto, meta: Meta): Promise<SesionEmitida> {
    const credenciales = () => new ErrorNegocio(HttpStatus.UNAUTHORIZED, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos');
    const u = await this.repo.buscarPorCorreo(dto.correo);
    if (!u) { await this.hasher.verificarFalso(dto.password); throw credenciales(); }

    if (u.bloqueado_hasta && u.bloqueado_hasta > new Date())
      throw new ErrorNegocio(HttpStatus.LOCKED, 'CUENTA_BLOQUEADA',
        `Cuenta bloqueada temporalmente. Podrás reintentar a las ${u.bloqueado_hasta.toISOString()}`, { bloqueadoHasta: u.bloqueado_hasta });

    if (!(await this.hasher.verify(u.password_hash, dto.password))) {
      await this.repo.registrarFalloLogin(u.id, MAX_INTENTOS_LOGIN, BLOQUEO_MINUTOS);
      await this.repo.auditar(this.db.pool, u.id, 'LOGIN_FALLIDO', meta.ip);
      throw credenciales();
    }
    if (u.estado === 'PENDIENTE')
      throw new ErrorNegocio(HttpStatus.FORBIDDEN, 'CORREO_NO_VERIFICADO', 'Debes verificar tu correo con el código que te enviamos');
    if (u.estado !== 'ACTIVO') throw new ErrorNegocio(HttpStatus.FORBIDDEN, 'CUENTA_INACTIVA', 'La cuenta no está activa');

    return this.db.tx(async (db) => {
      await this.repo.registrarAccesoExitoso(db, u.id);
      await this.repo.auditar(db, u.id, 'LOGIN', meta.ip);
      return this.emitirSesion(db, u, meta);
    }, u.id);
  }

  // ───────────────────────── Sesión ─────────────────────────
  async refrescar(refreshToken: string | undefined, meta: Meta): Promise<SesionEmitida> {
    const invalida = () => new ErrorNegocio(HttpStatus.UNAUTHORIZED, 'SESION_INVALIDA', 'Tu sesión expiró. Inicia sesión de nuevo');
    if (!refreshToken) throw invalida();
    const s = await this.repo.sesionPorHash(sha256(refreshToken));
    if (!s) throw invalida();
    if (s.revocada_en) {
      // Reutilizar un token ya rotado se toma como robo: se cierran todas las sesiones.
      // Una sesión cerrada por logout o por cambio de contraseña solo se rechaza (no arrastra a las demás).
      if (s.motivo_revocacion === null || s.motivo_revocacion === 'ROTADA') await this.repo.revocarSesionesDeUsuario(s.usuario_id);
      throw invalida();
    }
    if (s.expira_en <= new Date() || s.estado !== 'ACTIVO') throw invalida();
    const u = await this.repo.buscarPorId(s.usuario_id);
    if (!u) throw invalida();
    return this.db.tx(async (db) => {
      await this.repo.revocarSesion(db, s.id, 'ROTADA');
      return this.emitirSesion(db, u, meta);
    });
  }

  async cerrarSesion(refreshToken: string | undefined, meta: Meta) {
    if (!refreshToken) return;
    const s = await this.repo.sesionPorHash(sha256(refreshToken));
    if (!s) return;
    await this.repo.revocarSesion(this.db.pool, s.id, 'LOGOUT');
    await this.repo.auditar(this.db.pool, s.usuario_id, 'LOGOUT', meta.ip);
  }

  async yo(usuarioId: string) {
    return this.repo.contexto(usuarioId);
  }

  // ───────────────────────── Internos ─────────────────────────
  private async emitirSesion(db: Parameters<AuthRepository['crearSesion']>[0], u: UsuarioRow, meta: Meta): Promise<SesionEmitida> {
    const refreshToken = randomBytes(48).toString('base64url');
    const sid = await this.repo.crearSesion(db, u.id, sha256(refreshToken), REFRESH_TTL_DIAS, meta.dispositivo, meta.ip);
    // sid = sesión a la que pertenece este token; permite cerrar "las otras sesiones" sin cerrar la actual.
    const accessToken = await this.jwt.signAsync({ sub: u.id, sid }, { expiresIn: ACCESS_TTL_SEG });
    return { accessToken, expiresIn: ACCESS_TTL_SEG, refreshToken, usuario: { id: u.id, correo: u.correo, nombres: u.nombres, apellidos: u.apellidos } };
  }

  private async enviarCodigo(correo: string, nombre: string, codigo: string) {
    try {
      await this.mailer.enviarCodigoVerificacion(correo, nombre, codigo, CODIGO_VIGENCIA_MIN);
    } catch (e) { // la cuenta ya quedó creada; el usuario puede pedir reenvío
      this.log.error(`No se pudo enviar el código: ${(e as Error).message}`);
    }
  }
}
