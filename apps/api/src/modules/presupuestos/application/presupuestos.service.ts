import { HttpStatus, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import {
  ActualizarPresupuestoDto, CategoriasQueryDto, CrearPresupuestoDto, PresupuestosQueryDto,
} from './dto';
import { PresupuestosRepository, PresupuestoRow } from '../infrastructure/presupuestos.repository';

const errorEspacio = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');
const errorPermiso = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'SIN_PERMISO', 'No tienes permiso para gestionar presupuestos en este espacio');
const errorCategoria = () => new ErrorNegocio(HttpStatus.UNPROCESSABLE_ENTITY, 'CATEGORIA_INVALIDA', 'La categoría debe ser de gasto y pertenecer al espacio');
const errorDuplicado = () => new ErrorNegocio(HttpStatus.CONFLICT, 'PRESUPUESTO_DUPLICADO', 'Ya existe un presupuesto para esa categoría y mes');

function esIndiceUnicoPresupuesto(error: unknown): boolean {
  return typeof error === 'object' && error !== null
    && 'code' in error && 'constraint' in error
    && error.code === '23505' && error.constraint === 'ux_presupuesto_periodo';
}

function presentar(p: PresupuestoRow) {
  return {
    id: p.id,
    categoriaId: p.categoria_id,
    categoriaNombre: p.categoria_nombre,
    periodo: p.periodo,
    limite: Number(p.limite),
    umbralAlertaPct: p.umbral_alerta_pct,
    gastado: Number(p.gastado),
    porcentajeConsumo: Number(p.porcentaje_consumo),
    activo: p.activo,
  };
}

@Injectable()
export class PresupuestosService {
  constructor(private readonly db: DatabaseService, private readonly repo: PresupuestosRepository) {}

  async categorias(usuarioId: string, query: CategoriasQueryDto) {
    await this.verificarAcceso(usuarioId, query.espacioId);
    return this.repo.categorias(query.espacioId, query.tipo);
  }

  async listar(usuarioId: string, query: PresupuestosQueryDto) {
    await this.verificarAcceso(usuarioId, query.espacioId);
    return (await this.repo.listar(query.espacioId, query.periodo)).map(presentar);
  }

  async crear(usuarioId: string, dto: CrearPresupuestoDto) {
    const limite = dto.limite;
    this.validarLimite(limite);
    const periodoInicio = `${dto.periodo}-01`;
    try {
      const id = await this.db.tx(async (db) => {
        const espacio = await this.verificarAcceso(usuarioId, dto.espacioId, db);
        this.verificarPermiso(espacio.puedeGestionar);
        if (!(await this.repo.categoriaGastoExiste(db, dto.espacioId, dto.categoriaId))) throw errorCategoria();
        if (await this.repo.duplicadoActivo(db, dto.espacioId, dto.categoriaId, periodoInicio)) throw errorDuplicado();
        return this.repo.crear(db, {
          espacioId: dto.espacioId,
          categoriaId: dto.categoriaId,
          periodoInicio,
          limite,
          umbralAlertaPct: dto.umbralAlertaPct ?? 90,
          monedaCodigo: espacio.monedaCodigo,
          usuarioId,
        });
      }, usuarioId);
      return await this.obtener(id);
    } catch (error) {
      if (esIndiceUnicoPresupuesto(error)) throw errorDuplicado();
      throw error;
    }
  }

  async actualizar(usuarioId: string, id: string, dto: ActualizarPresupuestoDto) {
    const actualizacion: { limite?: number; umbralAlertaPct?: number; activo?: boolean } = {};
    if (dto.limite !== undefined) {
      const limite = dto.limite;
      this.validarLimite(limite);
      actualizacion.limite = limite;
    }
    if (dto.umbralAlertaPct !== undefined) actualizacion.umbralAlertaPct = dto.umbralAlertaPct;
    if (dto.activo !== undefined) actualizacion.activo = dto.activo;
    if (dto.limite === undefined && dto.umbralAlertaPct === undefined && dto.activo === undefined) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'DATOS_INVALIDOS', 'Indica al menos un campo para actualizar');
    }
    try {
      await this.db.tx(async (db) => {
        const presupuesto = await this.repo.obtener(id, db);
        if (!presupuesto) throw errorEspacio();
        const espacio = await this.verificarAcceso(usuarioId, presupuesto.espacio_id, db);
        this.verificarPermiso(espacio.puedeGestionar);
        if (actualizacion.activo === true && !presupuesto.activo
          && await this.repo.duplicadoActivo(db, espacio.id, presupuesto.categoria_id, `${presupuesto.periodo}-01`, id)) {
          throw errorDuplicado();
        }
        await this.repo.actualizar(db, id, actualizacion);
      }, usuarioId);
      return await this.obtener(id);
    } catch (error) {
      if (esIndiceUnicoPresupuesto(error)) throw errorDuplicado();
      throw error;
    }
  }

  private async obtener(id: string) {
    const p = await this.repo.obtener(id);
    if (!p) throw errorEspacio();
    return presentar(p);
  }

  private async verificarAcceso(usuarioId: string, espacioId: string | undefined, db?: Parameters<PresupuestosRepository['espacioAccesible']>[2]) {
    if (!espacioId) throw errorEspacio();
    const espacio = await this.repo.espacioAccesible(usuarioId, espacioId, db);
    if (!espacio) throw errorEspacio();
    return espacio;
  }

  private verificarPermiso(puedeGestionar: boolean) {
    if (!puedeGestionar) throw errorPermiso();
  }

  private validarLimite(limite: unknown): asserts limite is number {
    if (typeof limite !== 'number' || !Number.isFinite(limite) || limite <= 0) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'LIMITE_INVALIDO', 'El límite debe ser mayor a cero');
    }
    if (limite > 999999999999.99) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'LIMITE_INVALIDO', 'El límite no puede exceder 999999999999.99');
    }
    if (Math.round(limite * 100) / 100 !== limite) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'LIMITE_INVALIDO', 'El límite debe tener máximo dos decimales');
    }
  }
}
