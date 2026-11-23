import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { DatabaseService, ENV } from '../../../common/db/database.service';
import { Mailer } from '../../../common/mail/mailer';
import { Env } from '../../../config/env';
import { AuthRepository } from '../../auth/infrastructure/auth.repository';
import { generarCodigoFamilia, normalizarCodigoFamilia } from '../../auth/domain/codigos';
import { FAMILIA_CODIGO_DIAS } from '../../auth/domain/politicas';
import { ErrorNegocio } from '../../auth/application/errores';
import { CrearFamiliaDto, CrearInvitacionDto } from './dto';
import { FamiliaAcceso, FamiliasRepository } from '../infrastructure/familias.repository';

const INVITACION_DIAS = 7;
const errorFamilia = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'FAMILIA_NO_ENCONTRADA', 'No encontramos la familia');
const errorMetaPermiso = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'SIN_PERMISO', 'No tienes permiso para gestionar invitaciones de esta familia');
const errorYaTieneFamilia = () => new ErrorNegocio(HttpStatus.CONFLICT, 'YA_TIENE_FAMILIA', 'Ya eres administrador de una familia activa');
const errorMiembro = () => new ErrorNegocio(HttpStatus.CONFLICT, 'YA_ES_MIEMBRO', 'Esa persona ya es integrante de la familia');
const errorPendiente = () => new ErrorNegocio(HttpStatus.CONFLICT, 'INVITACION_PENDIENTE', 'Ya hay una invitación pendiente para ese correo');
const errorNoVigente = () => new ErrorNegocio(HttpStatus.CONFLICT, 'INVITACION_NO_VIGENTE', 'La invitación ya no está vigente');
const errorInvitacion = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'INVITACION_NO_ENCONTRADA', 'No encontramos la invitación');
const errorExpirada = () => new ErrorNegocio(HttpStatus.GONE, 'INVITACION_EXPIRADA', 'La invitación expiró');
const errorOtroCorreo = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'INVITACION_OTRO_CORREO', 'Esta invitación es para otro correo');
const errorCodigoFamilia = () => new ErrorNegocio(HttpStatus.BAD_REQUEST, 'CODIGO_FAMILIA_INVALIDO', 'El código de familia no es válido o ya venció');
const errorYaPertenece = () => new ErrorNegocio(HttpStatus.CONFLICT, 'YA_TIENE_FAMILIA', 'Ya perteneces a una familia');

const sha256 = (token: string) => createHash('sha256').update(token).digest('hex');
const generarToken = () => randomBytes(32).toString('base64url');

function mesActualISO(): string {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
}

function esInvitacionDuplicada(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error
    && error.code === '23505' && 'constraint' in error && error.constraint === 'ux_invitacion_pendiente';
}

function enmascararCorreo(correo: string): string {
  const [local, dominio] = correo.split('@');
  return `${local[0] ?? '*'}***@${dominio}`;
}

@Injectable()
export class FamiliasService {
  private readonly log = new Logger(FamiliasService.name);

  constructor(
    private readonly db: DatabaseService,
    private readonly repo: FamiliasRepository,
    private readonly authRepo: AuthRepository,
    private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async crear(usuarioId: string, dto: CrearFamiliaDto) {
    return this.db.tx(async (db) => {
      await this.repo.bloquearUsuario(db, usuarioId);
      if (await this.repo.yaEsAdminActivo(db, usuarioId)) throw errorYaTieneFamilia();
      const { familiaId } = await this.authRepo.crearFamilia(
        db, usuarioId, dto.nombre, generarCodigoFamilia(), FAMILIA_CODIGO_DIAS,
      );
      return { id: familiaId, nombre: dto.nombre };
    }, usuarioId);
  }

  async unirse(usuarioId: string, codigo: string) {
    const codigoNormalizado = normalizarCodigoFamilia(codigo);
    return this.db.tx(async (db) => {
      const familia = await this.authRepo.familiaPorCodigo(codigoNormalizado, db, true);
      if (!familia?.vigente) throw errorCodigoFamilia();

      const actual = await this.repo.buscarFamilia(usuarioId, familia.id, db);
      if (actual) return { familiaId: familia.id, familia: familia.nombre, rol: actual.miRol, yaEraMiembro: true };

      if (await this.repo.familiaDelMiembro(usuarioId, db)) throw errorYaPertenece();

      await this.repo.unirMiembro(db, familia.id, usuarioId, 'EDITOR');
      await this.repo.incrementarUsosCodigo(db, familia.id);
      return { familiaId: familia.id, familia: familia.nombre, rol: 'EDITOR' };
    }, usuarioId);
  }

  async obtener(usuarioId: string, familiaId: string) {
    const familia = await this.repo.buscarFamilia(usuarioId, familiaId);
    if (!familia) throw errorFamilia();
    const [miembros, invitaciones] = await Promise.all([
      this.repo.miembros(familiaId),
      familia.puedeInvitar ? this.repo.invitacionesPendientes(familiaId) : Promise.resolve([]),
    ]);
    return {
      id: familia.id,
      nombre: familia.nombre,
      miRol: familia.miRol,
      miembros: miembros.map((miembro) => ({
        usuarioId: miembro.usuario_id,
        nombres: miembro.nombres,
        apellidos: miembro.apellidos,
        rol: miembro.rol_codigo,
        unidoEn: miembro.unido_en,
      })),
      invitacionesPendientes: invitaciones.map((invitacion) => ({
        id: invitacion.id,
        correo: invitacion.correo_invitado,
        rol: invitacion.rol_codigo,
        creadaEn: invitacion.creada_en,
        expiraEn: invitacion.expira_en,
      })),
    };
  }

  async invitar(usuarioId: string, familiaId: string, dto: CrearInvitacionDto) {
    const token = generarToken();
    let invitacion: {
      id: string; correo_invitado: string; rol_codigo: string; expira_en: Date;
      familia: FamiliaAcceso; invitador: string;
    };
    try {
      invitacion = await this.db.tx(async (db) => {
        const familia = await this.verificarPermiso(usuarioId, familiaId, db);
        if (await this.repo.correoEsMiembroActivo(db, familiaId, dto.correo)) throw errorMiembro();
        await this.repo.expirarPendientePorCorreo(db, familiaId, dto.correo);
        const creado = await this.repo.crearInvitacion(db, {
          familiaId, correo: dto.correo, rol: dto.rol, tokenHash: sha256(token), usuarioId, dias: INVITACION_DIAS,
        });
        return {
          ...creado,
          familia,
          invitador: await this.repo.nombreInvitador(db, usuarioId),
        };
      }, usuarioId);
    } catch (error) {
      if (esInvitacionDuplicada(error)) throw errorPendiente();
      throw error;
    }

    let correoEnviado = true;
    try {
      await this.mailer.enviarInvitacion(invitacion.correo_invitado, {
        invitador: invitacion.invitador,
        familia: invitacion.familia.nombre,
        rol: invitacion.rol_codigo,
        enlace: `${this.env.webBaseUrl}/invitaciones/${token}`,
        dias: INVITACION_DIAS,
      });
    } catch {
      correoEnviado = false;
      this.log.warn(`No se pudo enviar el correo de invitación ${invitacion.id}`);
    }
    return {
      id: invitacion.id,
      correo: invitacion.correo_invitado,
      rol: invitacion.rol_codigo,
      expiraEn: invitacion.expira_en,
      ...(correoEnviado ? {} : { correoEnviado: false }),
    };
  }

  async cancelar(usuarioId: string, familiaId: string, invitacionId: string): Promise<void> {
    await this.db.tx(async (db) => {
      await this.verificarPermiso(usuarioId, familiaId, db);
      if (!await this.repo.cancelarInvitacion(db, familiaId, invitacionId)) throw errorNoVigente();
    }, usuarioId);
  }

  async resumen(usuarioId: string, familiaId: string) {
    const familia = await this.repo.buscarFamilia(usuarioId, familiaId);
    if (!familia) throw errorFamilia();
    const espacio = await this.repo.espacioFamiliar(familiaId);
    if (!espacio) throw errorFamilia();
    const periodoInicio = `${mesActualISO()}-01`;
    const datos = await this.repo.resumenFamilia(espacio.id, periodoInicio);
    return {
      mes: mesActualISO(),
      monedaCodigo: espacio.monedaCodigo,
      nombre: familia.nombre,
      saldo: datos.saldo,
      ingresos: datos.ingresos,
      gastos: datos.gastos,
      aportes: datos.aportes,
      presupuestos: datos.presupuestos.map((presupuesto) => ({
        id: presupuesto.id,
        categoriaId: presupuesto.categoria_id,
        categoriaNombre: presupuesto.categoria_nombre,
        limite: Number(presupuesto.limite),
        gastado: Number(presupuesto.gastado),
        porcentajeConsumo: Number(presupuesto.porcentaje_consumo),
      })),
      porIntegrante: datos.porIntegrante.map((integrante) => ({
        usuarioId: integrante.usuario_id,
        nombre: integrante.nombre,
        total: Number(integrante.total),
      })),
    };
  }

  async consultarInvitacion(token: string) {
    const invitacion = await this.db.tx(async (db) => {
      const encontrada = await this.repo.invitacionPorHash(db, sha256(token), true);
      if (!encontrada) return undefined;
      if (encontrada.estado === 'PENDIENTE' && encontrada.expira_en <= new Date()) {
        await this.repo.actualizarEstado(db, encontrada.id, 'EXPIRADA');
        encontrada.estado = 'EXPIRADA';
      }
      return encontrada;
    });
    if (!invitacion) throw errorInvitacion();
    return {
      familia: invitacion.familia,
      rol: invitacion.rol_codigo,
      correoEnmascarado: enmascararCorreo(invitacion.correo_invitado),
      estado: invitacion.estado,
      expiraEn: invitacion.expira_en,
    };
  }

  async aceptar(usuarioId: string, token: string) {
    const resultado = await this.db.tx(async (db) => {
      const invitacion = await this.repo.invitacionPorHash(db, sha256(token), true);
      if (!invitacion) return { error: 'INEXISTENTE' as const };
      if (invitacion.estado !== 'PENDIENTE') {
        if (invitacion.estado === 'EXPIRADA' && invitacion.expira_en <= new Date()) {
          return { error: 'EXPIRADA' as const };
        }
        return { error: 'NO_VIGENTE' as const };
      }
      if (invitacion.expira_en <= new Date()) {
        await this.repo.actualizarEstado(db, invitacion.id, 'EXPIRADA');
        return { error: 'EXPIRADA' as const };
      }
      const correo = await this.repo.correoUsuario(db, usuarioId);
      if (!correo || correo.toLowerCase() !== invitacion.correo_invitado.toLowerCase()) {
        return { error: 'OTRO_CORREO' as const };
      }
      await this.repo.unirMiembro(db, invitacion.familia_id, usuarioId, invitacion.rol_codigo);
      await this.repo.actualizarEstado(db, invitacion.id, 'ACEPTADA');
      return {
        familiaId: invitacion.familia_id,
        familia: invitacion.familia,
        rol: invitacion.rol_codigo,
      };
    }, usuarioId);
    if ('error' in resultado) {
      if (resultado.error === 'INEXISTENTE') throw errorInvitacion();
      if (resultado.error === 'EXPIRADA') throw errorExpirada();
      if (resultado.error === 'OTRO_CORREO') throw errorOtroCorreo();
      throw errorNoVigente();
    }
    return resultado;
  }

  private async verificarPermiso(
    usuarioId: string,
    familiaId: string,
    db?: Parameters<FamiliasRepository['buscarFamilia']>[2],
  ) {
    const familia = await this.repo.buscarFamilia(usuarioId, familiaId, db);
    if (!familia) throw errorFamilia();
    if (!familia.puedeInvitar) throw errorMetaPermiso();
    return familia;
  }
}
