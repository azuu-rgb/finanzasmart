import { HttpStatus, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import { ActualizarMovimientoDto, CrearMovimientoDto, MovimientosQueryDto } from './dto';
import { EspacioMov, MovimientoRow, MovimientosRepository } from '../infrastructure/movimientos.repository';
import { NotificacionesService } from '../../notificaciones/application/notificaciones.service';

const errorEspacio = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');
const errorPermiso = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'SIN_PERMISO', 'No tienes permiso para registrar movimientos en este espacio');
const errorPermisoEdicion = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'SIN_PERMISO', 'No tienes permiso para editar o eliminar este movimiento');
const errorCategoria = () => new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'CATEGORIA_INVALIDA', 'La categoría no es válida para este movimiento');
const errorCuenta = () => new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'CUENTA_INVALIDA', 'La cuenta no pertenece al espacio o no está activa');
const errorMovimiento = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'MOVIMIENTO_NO_ENCONTRADO', 'No encontramos el movimiento');
const errorEliminado = () => new ErrorNegocio(HttpStatus.CONFLICT, 'MOVIMIENTO_ELIMINADO', 'El movimiento ya fue eliminado');
const errorConflicto = () => new ErrorNegocio(HttpStatus.CONFLICT, 'CONFLICTO_VERSION', 'El movimiento fue modificado por otra persona; recarga e intenta de nuevo');
const errorTipo = () => new ErrorNegocio(HttpStatus.BAD_REQUEST, 'TIPO_NO_SOPORTADO', 'Las transferencias no se pueden editar en esta versión');

function fechaHoyMexico(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valores = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function presentar(m: MovimientoRow) {
  return {
    id: m.id,
    tipo: m.tipo,
    monto: Number(m.monto),
    monedaCodigo: m.moneda_codigo,
    fechaOperacion: m.fecha_operacion,
    descripcion: m.descripcion,
    notas: m.notas,
    categoriaId: m.categoria_id,
    categoriaNombre: m.categoria_nombre,
    cuentaId: m.cuenta_origen_id ?? m.cuenta_destino_id,
    cuentaNombre: m.cuenta_nombre,
    registradoPor: m.registrado_por,
    integrante: m.integrante,
    version: m.version,
    creadoEn: m.creado_en,
    actualizadoEn: m.actualizado_en,
  };
}

function esViolacionFk(error: unknown, constraints: string[]): boolean {
  return typeof error === 'object' && error !== null
    && 'code' in error && 'constraint' in error
    && error.code === '23503' && constraints.includes(error.constraint as string);
}

@Injectable()
export class MovimientosService {
  constructor(
    private readonly db: DatabaseService,
    private readonly repo: MovimientosRepository,
    private readonly notificaciones: NotificacionesService,
  ) {}

  async crear(usuarioId: string, dto: CrearMovimientoDto) {
    const monto = dto.monto;
    this.validarMonto(monto);
    const fechaOperacion = dto.fechaOperacion ?? fechaHoyMexico();
    this.validarFecha(fechaOperacion);

    try {
      return await this.db.tx(async (db) => {
        const espacio = await this.verificarAcceso(usuarioId, dto.espacioId, db);
        this.verificarPermiso(espacio.puedeCrear);

        if (!(await this.repo.categoriaExiste(db, espacio.id, dto.categoriaId, dto.tipo))) throw errorCategoria();
        if (!(await this.repo.cuentaExiste(db, espacio.id, dto.cuentaId, espacio.monedaCodigo))) throw errorCuenta();

        const id = await this.repo.crear(db, {
          espacioId: espacio.id,
          tipo: dto.tipo,
          monto,
          monedaCodigo: espacio.monedaCodigo,
          fechaOperacion,
          descripcion: dto.descripcion,
          notas: dto.notas,
          categoriaId: dto.categoriaId,
          cuentaId: dto.cuentaId,
          usuarioId,
        });

        const movimiento = await this.repo.obtener(db, id);
        if (!movimiento) throw errorMovimiento();
        if (dto.tipo === 'GASTO') {
          await this.notificaciones.evaluarPresupuestos(db, espacio.id, dto.categoriaId, fechaOperacion);
        }
        const saldoCuenta = await this.repo.saldoCuenta(db, dto.cuentaId);
        return { ...presentar(movimiento), saldoCuenta };
      }, usuarioId);
    } catch (error) {
      if (esViolacionFk(error, ['fk_mov_categoria_espacio', 'fk_mov_categoria_tipo'])) throw errorCategoria();
      if (esViolacionFk(error, ['fk_mov_origen_espacio', 'fk_mov_origen_moneda', 'fk_mov_destino_espacio', 'fk_mov_destino_moneda'])) throw errorCuenta();
      throw error;
    }
  }

  async listar(usuarioId: string, query: MovimientosQueryDto) {
    const espacio = await this.verificarAcceso(usuarioId, query.espacioId);
    if (query.desde && query.hasta && query.desde > query.hasta) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'RANGO_FECHAS_INVALIDO', 'La fecha inicial no puede ser posterior a la fecha final');
    }
    const pagina = query.pagina ?? 1;
    const limite = query.limite ?? 20;
    const { items, total } = await this.repo.listar(espacio.id, {
      categoria: query.categoria,
      tipo: query.tipo,
      cuenta: query.cuenta,
      desde: query.desde,
      hasta: query.hasta,
      pagina,
      limite,
      soloPropios: espacio.tipo === 'FAMILIAR' && !espacio.puedeVer,
      usuarioId,
    });
    return { items: items.map(presentar), total, pagina, limite };
  }

  async actualizar(usuarioId: string, id: string, dto: ActualizarMovimientoDto) {
    const hayCambios = dto.monto !== undefined || dto.categoriaId !== undefined || dto.cuentaId !== undefined
      || dto.fechaOperacion !== undefined || dto.descripcion !== undefined || dto.notas !== undefined;
    if (!hayCambios) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'DATOS_INVALIDOS', 'Indica al menos un campo para actualizar');
    }
    let monto: number | undefined;
    if (dto.monto !== undefined) {
      const valor = dto.monto;
      this.validarMonto(valor);
      monto = valor;
    }
    if (dto.fechaOperacion !== undefined) this.validarFecha(dto.fechaOperacion);

    return this.db.tx(async (db) => {
      const movimiento = await this.repo.obtenerEstado(db, id);
      if (!movimiento) throw errorMovimiento();
      if (movimiento.eliminado) throw errorEliminado();
      const espacio = await this.verificarAcceso(usuarioId, movimiento.espacio_id, db);
      this.verificarPermisoEdicion(espacio, movimiento.registrado_por === usuarioId);
      if (movimiento.version !== dto.version) throw errorConflicto();
      if (movimiento.tipo === 'TRANSFERENCIA') throw errorTipo();
      if (dto.categoriaId !== undefined
        && !(await this.repo.categoriaExiste(db, movimiento.espacio_id, dto.categoriaId, movimiento.tipo))) {
        throw errorCategoria();
      }
      if (dto.cuentaId !== undefined
        && !(await this.repo.cuentaExiste(db, movimiento.espacio_id, dto.cuentaId, espacio.monedaCodigo))) {
        throw errorCuenta();
      }

      const actualizado = await this.repo.actualizar(db, id, dto.version, {
        tipo: movimiento.tipo,
        monto,
        categoriaId: dto.categoriaId,
        cuentaId: dto.cuentaId,
        fechaOperacion: dto.fechaOperacion,
        descripcion: dto.descripcion,
        notas: dto.notas,
      });
      if (!actualizado) throw errorConflicto();

      const actual = await this.repo.obtener(db, id);
      if (!actual) throw errorMovimiento();
      return presentar(actual);
    }, usuarioId);
  }

  async eliminar(usuarioId: string, id: string) {
    return this.db.tx(async (db) => {
      const movimiento = await this.repo.obtenerEstado(db, id);
      if (!movimiento) throw errorMovimiento();
      if (movimiento.eliminado) throw errorEliminado();
      const espacio = await this.verificarAcceso(usuarioId, movimiento.espacio_id, db);
      this.verificarPermisoEdicion(espacio, movimiento.registrado_por === usuarioId);
      const eliminado = await this.repo.eliminar(db, id, usuarioId);
      if (!eliminado) throw errorEliminado();
      return { id, eliminado: true };
    }, usuarioId);
  }

  private verificarPermisoEdicion(espacio: EspacioMov, esPropio: boolean) {
    if (esPropio && !espacio.puedeEditarPropio) throw errorPermisoEdicion();
    if (!esPropio && !espacio.puedeEditarTodos) throw errorPermisoEdicion();
  }

  private async verificarAcceso(
    usuarioId: string,
    espacioId: string,
    db?: Parameters<MovimientosRepository['espacioAccesible']>[2],
  ) {
    const espacio = await this.repo.espacioAccesible(usuarioId, espacioId, db);
    if (!espacio) throw errorEspacio();
    return espacio;
  }

  private verificarPermiso(puedeCrear: boolean) {
    if (!puedeCrear) throw errorPermiso();
  }

  private validarMonto(monto: unknown): asserts monto is number {
    if (typeof monto !== 'number' || !Number.isFinite(monto) || monto <= 0) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_INVALIDO', 'El monto debe ser mayor a cero');
    }
    if (monto > 999999999999.99) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_INVALIDO', 'El monto no puede exceder 999999999999.99');
    }
    if (Math.round(monto * 100) / 100 !== monto) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_INVALIDO', 'El monto debe tener máximo dos decimales');
    }
  }

  private validarFecha(fecha: unknown): asserts fecha is string {
    const formatoValido = typeof fecha === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      && !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))
      && new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha;
    if (!formatoValido) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'FECHA_INVALIDA', 'La fecha de operación no es válida');
    }
    if (fecha > fechaHoyMexico()) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'FECHA_INVALIDA', 'La fecha de operación no puede ser futura');
    }
  }
}
