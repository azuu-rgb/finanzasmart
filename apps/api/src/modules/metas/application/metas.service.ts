import { HttpStatus, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../../common/db/database.service';
import { ErrorNegocio } from '../../auth/application/errores';
import { ActualizarMetaDto, CrearMetaDto, MetasQueryDto, RegistrarAporteMetaDto, ReportesMetasQueryDto } from './dto';
import { MetaRow, MetasRepository } from '../infrastructure/metas.repository';

const errorEspacio = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');
const errorMeta = () => new ErrorNegocio(HttpStatus.NOT_FOUND, 'META_NO_ENCONTRADA', 'No encontramos la meta');
const errorPermiso = () => new ErrorNegocio(HttpStatus.FORBIDDEN, 'SIN_PERMISO', 'No tienes permiso para gestionar metas en este espacio');
const errorDuplicada = () => new ErrorNegocio(HttpStatus.CONFLICT, 'META_DUPLICADA', 'Ya tienes una meta con ese nombre');
const errorCerrada = () => new ErrorNegocio(HttpStatus.CONFLICT, 'META_CERRADA', 'No se puede editar una meta cancelada o lograda');
const errorNoActiva = () => new ErrorNegocio(HttpStatus.CONFLICT, 'META_NO_ACTIVA', 'Solo puedes aportar a metas activas');

function esIndiceUnicoMeta(error: unknown): boolean {
  return typeof error === 'object' && error !== null
    && 'code' in error && 'constraint' in error
    && error.code === '23505' && error.constraint === 'ux_meta_nombre';
}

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

function presentar(meta: MetaRow) {
  return {
    id: meta.id,
    nombre: meta.nombre,
    descripcion: meta.descripcion,
    montoObjetivo: Number(meta.monto_objetivo),
    monedaCodigo: meta.moneda_codigo,
    fechaLimite: meta.fecha_limite,
    estado: meta.estado,
    aportado: Number(meta.aportado),
    porcentaje: Number(meta.porcentaje),
    restante: Number(meta.restante),
  };
}

@Injectable()
export class MetasService {
  constructor(private readonly db: DatabaseService, private readonly repo: MetasRepository) {}

  async listar(usuarioId: string, query: MetasQueryDto) {
    await this.verificarAcceso(usuarioId, query.espacioId);
    return (await this.repo.listar(query.espacioId)).map(presentar);
  }

  async reportes(usuarioId: string, query: ReportesMetasQueryDto) {
    await this.verificarAcceso(usuarioId, query.espacioId);
    if (query.desde && query.hasta && query.desde > query.hasta) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'RANGO_FECHAS_INVALIDO', 'La fecha inicial no puede ser posterior a la fecha final');
    }

    const filas = await this.repo.reportes(query.espacioId, {
      metaId: query.metaId,
      desde: query.desde,
      hasta: query.hasta,
      estado: query.estado ?? 'TODAS',
      limite: query.limite ?? 20,
    });
    const reportes = new Map<string, {
      meta: ReturnType<typeof presentar> & { creadaEn: string };
      resumen: { totalAportado: number; aportesRealizados: number; promedioPorAporte: number | null; ultimoAporte: string | null };
      eventos: Record<string, unknown>[];
      eventosTotal: number;
      serieAportes: { fecha: string; acumulado: number }[];
    }>();

    for (const fila of filas) {
      let reporte = reportes.get(fila.id);
      if (!reporte) {
        reporte = {
          meta: { ...presentar(fila), creadaEn: fila.creada_en },
          resumen: {
            totalAportado: Number(fila.total_aportado),
            aportesRealizados: Number(fila.cantidad_aportes),
            promedioPorAporte: fila.promedio_aporte === null ? null : Number(fila.promedio_aporte),
            ultimoAporte: fila.ultimo_aporte,
          },
          eventos: [],
          eventosTotal: Number(fila.eventos_total),
          serieAportes: fila.serie_aportes ?? [],
        };
        reportes.set(fila.id, reporte);
      }
      if (!fila.evento_id) continue;

      const camposAuditoria = ['nombre', 'descripcion', 'monto_objetivo', 'fecha_limite', 'estado'];
      const cambios = Object.keys(fila.datos_despues ?? {}).filter((campo) => camposAuditoria.includes(campo)).filter((campo) =>
        JSON.stringify(fila.datos_antes?.[campo]) !== JSON.stringify(fila.datos_despues?.[campo]));
      reporte.eventos.push({
        id: fila.evento_id,
        tipo: fila.evento_tipo,
        fecha: fila.evento_fecha,
        monto: fila.evento_monto === null ? null : Number(fila.evento_monto),
        integrante: fila.integrante || null,
        acumuladoDespues: fila.acumulado_despues === null ? null : Number(fila.acumulado_despues),
        cambios,
      });
    }

    return [...reportes.values()];
  }

  async detalle(usuarioId: string, id: string) {
    const meta = await this.repo.obtener(this.db.pool, id);
    if (!meta) throw errorMeta();
    const espacio = await this.repo.espacioAccesible(usuarioId, meta.espacio_id);
    if (!espacio) throw errorMeta();
    return {
      ...presentar(meta),
      aportes: (await this.repo.listarAportes(this.db.pool, id)).map((aporte) => ({
        id: aporte.id,
        monto: Number(aporte.monto),
        fechaAporte: aporte.fecha_aporte,
        nota: aporte.nota,
      })),
    };
  }

  async registrarAporte(usuarioId: string, id: string, dto: RegistrarAporteMetaDto) {
    const monto = dto.monto;
    this.validarMontoAporte(monto);
    const fechaAporte = dto.fechaAporte ?? fechaHoyMexico();
    this.validarFechaAporte(fechaAporte);

    return this.db.tx(async (db) => {
      const { meta, estabaBloqueada } = await this.repo.bloquearParaAporte(db, id);
      if (!meta) throw errorMeta();
      const espacio = await this.repo.espacioAccesible(usuarioId, meta.espacio_id, db);
      if (!espacio) throw errorMeta();
      this.verificarPermiso(espacio.puedeGestionar);
      if (meta.estado !== 'ACTIVA' && !(estabaBloqueada && meta.estado === 'LOGRADA')) {
        throw errorNoActiva();
      }

      const aporte = await this.repo.registrarAporte(db, {
        metaId: id,
        monto,
        fechaAporte,
        nota: dto.nota,
        usuarioId,
      });
      let actualizada = await this.repo.obtener(db, id);
      if (!actualizada) throw errorMeta();

      const lograda = Number(actualizada.aportado) >= Number(actualizada.monto_objetivo);
      if (lograda && actualizada.estado !== 'LOGRADA') {
        await this.repo.marcarLograda(db, id);
        actualizada = await this.repo.obtener(db, id);
        if (!actualizada) throw errorMeta();
      }

      return {
        aporte: {
          id: aporte.id,
          monto: Number(aporte.monto),
          fechaAporte: aporte.fecha_aporte,
          nota: aporte.nota,
        },
        meta: presentar(actualizada),
        lograda,
      };
    }, usuarioId);
  }

  async crear(usuarioId: string, dto: CrearMetaDto) {
    const montoObjetivo = dto.montoObjetivo;
    this.validarMonto(montoObjetivo);
    this.validarFechaLimite(dto.fechaLimite);
    try {
      const id = await this.db.tx(async (db) => {
        const espacio = await this.verificarAcceso(usuarioId, dto.espacioId, db);
        this.verificarPermiso(espacio.puedeGestionar);
        if (await this.repo.nombreDuplicado(db, espacio.id, dto.nombre)) throw errorDuplicada();
        return this.repo.crear(db, {
          espacioId: espacio.id,
          nombre: dto.nombre,
          descripcion: dto.descripcion,
          montoObjetivo,
          monedaCodigo: espacio.monedaCodigo,
          fechaLimite: dto.fechaLimite,
          usuarioId,
        });
      }, usuarioId);
      return await this.obtener(id);
    } catch (error) {
      if (esIndiceUnicoMeta(error)) throw errorDuplicada();
      throw error;
    }
  }

  async actualizar(usuarioId: string, id: string, dto: ActualizarMetaDto) {
    const cambio: {
      nombre?: string;
      descripcion?: string;
      montoObjetivo?: number;
      fechaLimite?: string;
      estado?: 'ACTIVA' | 'PAUSADA' | 'CANCELADA';
    } = {};
    if (dto.nombre !== undefined) cambio.nombre = dto.nombre;
    if (dto.descripcion !== undefined) cambio.descripcion = dto.descripcion;
    if (dto.montoObjetivo !== undefined) {
      const montoObjetivo = dto.montoObjetivo;
      this.validarMonto(montoObjetivo);
      cambio.montoObjetivo = montoObjetivo;
    }
    if (dto.fechaLimite !== undefined) {
      this.validarFechaLimite(dto.fechaLimite);
      cambio.fechaLimite = dto.fechaLimite;
    }
    if (dto.estado !== undefined) cambio.estado = dto.estado;
    if (Object.keys(cambio).length === 0) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'DATOS_INVALIDOS', 'Indica al menos un campo para actualizar');
    }

    try {
      await this.db.tx(async (db) => {
        const meta = await this.repo.obtener(db, id);
        if (!meta) throw errorMeta();
        const espacio = await this.verificarAcceso(usuarioId, meta.espacio_id, db);
        this.verificarPermiso(espacio.puedeGestionar);
        if (meta.estado === 'CANCELADA' || meta.estado === 'LOGRADA') throw errorCerrada();
        if (cambio.nombre !== undefined && await this.repo.nombreDuplicado(db, espacio.id, cambio.nombre, id)) {
          throw errorDuplicada();
        }
        await this.repo.actualizar(db, id, cambio);
      }, usuarioId);
      return await this.obtener(id);
    } catch (error) {
      if (esIndiceUnicoMeta(error)) throw errorDuplicada();
      throw error;
    }
  }

  private async obtener(id: string) {
    const meta = await this.repo.obtener(this.db.pool, id);
    if (!meta) throw errorMeta();
    return presentar(meta);
  }

  private async verificarAcceso(usuarioId: string, espacioId: string, db?: Parameters<MetasRepository['espacioAccesible']>[2]) {
    const espacio = await this.repo.espacioAccesible(usuarioId, espacioId, db);
    if (!espacio) throw errorEspacio();
    return espacio;
  }

  private verificarPermiso(puedeGestionar: boolean) {
    if (!puedeGestionar) throw errorPermiso();
  }

  private validarMonto(monto: unknown): asserts monto is number {
    if (typeof monto !== 'number' || !Number.isFinite(monto) || monto <= 0) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_OBJETIVO_INVALIDO', 'El objetivo debe ser mayor a cero');
    }
    if (monto > 999999999999.99) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_OBJETIVO_INVALIDO', 'El objetivo no puede exceder 999999999999.99');
    }
    if (Math.round(monto * 100) / 100 !== monto) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_OBJETIVO_INVALIDO', 'El objetivo debe tener máximo dos decimales');
    }
  }

  private validarFechaLimite(fecha: string) {
    const formatoValido = /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      && !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))
      && new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha;
    if (!formatoValido || fecha <= fechaHoyMexico()) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'FECHA_LIMITE_INVALIDA', 'La fecha límite debe ser futura');
    }
  }

  private validarMontoAporte(monto: unknown): asserts monto is number {
    if (typeof monto !== 'number' || !Number.isFinite(monto) || monto <= 0
      || monto > 999999999999.99 || Math.round(monto * 100) / 100 !== monto) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'MONTO_APORTE_INVALIDO', 'El monto debe ser mayor a cero');
    }
  }

  private validarFechaAporte(fecha: unknown): asserts fecha is string {
    const formatoValido = typeof fecha === 'string'
      && /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      && !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))
      && new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha;
    if (!formatoValido || typeof fecha !== 'string' || fecha > fechaHoyMexico()) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'FECHA_APORTE_INVALIDA', 'La fecha del aporte no puede ser futura');
    }
  }
}
