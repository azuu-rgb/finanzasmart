import { HttpStatus, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import { normalizarTelefono } from '../../auth/domain/politicas';
import { AuthRepository } from '../../auth/infrastructure/auth.repository';
import { PasswordHasher } from '../../auth/infrastructure/password-hasher';
import { PerfilRepository } from '../infrastructure/perfil.repository';
import { ActualizarPerfilDto, CambiarContrasenaDto } from './dto';

@Injectable()
export class PerfilService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: PerfilRepository,
    private readonly auth: AuthRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async obtener(usuarioId: string) {
    const p = await this.repo.obtener(usuarioId);
    if (!p) throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'PERFIL_NO_ENCONTRADO', 'No encontramos tu perfil');
    return p;
  }

  // Escenario 1: actualizar datos del perfil
  async actualizar(usuarioId: string, d: ActualizarPerfilDto, ip: string | null) {
    let telefono: string | undefined;
    if (d.telefono !== undefined) {
      const t = normalizarTelefono(d.telefono);
      if (!t) throw new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'TELEFONO_INVALIDO', 'Teléfono inválido');
      telefono = t;
    }
    if (d.monedaCodigo && !(await this.repo.monedaActiva(d.monedaCodigo)))
      throw new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'MONEDA_INVALIDA', 'La moneda elegida no está disponible');

    const antes = await this.obtener(usuarioId);
    await this.db.tx(async (db) => {
      await this.repo.actualizarPerfil(db, usuarioId, { nombres: d.nombres, apellidos: d.apellidos, telefono });
      if (d.monedaCodigo) await this.repo.guardarMoneda(db, usuarioId, d.monedaCodigo);
      await this.auth.auditar(db, usuarioId, 'ACTUALIZAR', ip, { campos: Object.keys(d).filter((k) => (d as any)[k] !== undefined), antes: { nombres: antes.nombres, apellidos: antes.apellidos, monedaCodigo: antes.monedaCodigo } });
    }, usuarioId);
    return this.obtener(usuarioId);
  }

  // Escenarios 2 y 3: cambiar contraseña
  async cambiarContrasena(usuarioId: string, sesionId: string | undefined, d: CambiarContrasenaDto, ip: string | null) {
    const u = await this.auth.buscarPorId(usuarioId);
    if (!u || !(await this.hasher.verify(u.password_hash, d.actual)))
      throw new ErrorNegocio(HttpStatus.UNAUTHORIZED, 'CONTRASENA_ACTUAL_INCORRECTA', 'La contraseña actual es incorrecta');
    if (await this.hasher.verify(u.password_hash, d.nueva))
      throw new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'CONTRASENA_REPETIDA', 'La nueva contraseña debe ser distinta a la actual');

    const hash = await this.hasher.hash(d.nueva);
    // Una sola transacción: o cambia la contraseña y se cierran las demás sesiones, o no pasa nada.
    await this.db.tx(async (db) => {
      await this.repo.guardarHash(db, usuarioId, hash);
      await this.repo.revocarOtrasSesiones(db, usuarioId, sesionId);
      await this.auth.auditar(db, usuarioId, 'CAMBIO_PASSWORD', ip);
    }, usuarioId);
  }
}
