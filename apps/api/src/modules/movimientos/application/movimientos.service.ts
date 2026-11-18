import { HttpStatus, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import { CrearMovimientoDto, MovimientosQueryDto } from './dto';
import { MovimientoRow, MovimientosRepository } from '../infrastructure/movimientos.repository';

const errorEspacio = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');
const errorPermiso = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'SIN_PERMISO', 'No tienes permiso para registrar movimientos en este espacio');
const errorCategoria = () => new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'CATEGORIA_INVALIDA', 'La categoría no es válida para este movimiento');
const errorCuenta = () => new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'CUENTA_INVALIDA', 'La cuenta no pertenece al espacio o no está activa');
const errorMovimiento = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'MOVIMIENTO_NO_ENCONTRADO', 'No encontramos el movimiento');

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
  constructor(private readonly db: DatabaseService, private readonly repo: MovimientosRepository) {}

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
  }
}
