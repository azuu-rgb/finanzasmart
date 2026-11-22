import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorNegocio } from '../../auth/application/errores';
import { ReporteCategoriasDto } from './dto';
import { ReportesRepository } from '../infrastructure/reportes.repository';

function porcentaje(parte: number, total: number): number {
  return total > 0 ? Math.round(parte / total * 10000) / 100 : 0;
}

function csv(valor: string): string {
  return `"${valor.replace(/"/g, '""')}"`;
}

@Injectable()
export class ReportesService {
  constructor(private readonly repo: ReportesRepository) {}

  async categorias(usuarioId: string, dto: ReporteCategoriasDto) {
    const espacio = await this.repo.espacioAccesible(usuarioId, dto.espacioId);
    if (!espacio) throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');
    if (dto.desde && dto.hasta && dto.desde > dto.hasta) {
      throw new ErrorNegocio(HttpStatus.BAD_REQUEST, 'RANGO_FECHAS_INVALIDO', 'La fecha inicial no puede ser posterior a la fecha final');
    }

    const tipo = dto.tipo ?? 'GASTO';
    const filas = await this.repo.porCategoria(espacio.id, {
      desde: dto.desde,
      hasta: dto.hasta,
      tipo,
      soloPropios: espacio.tipo === 'FAMILIAR' && !espacio.puedeVer,
      usuarioId,
    });
    const total = filas.reduce((suma, fila) => suma + Number(fila.total), 0);
    return {
      desde: dto.desde ?? null,
      hasta: dto.hasta ?? null,
      tipo,
      total,
      categorias: filas.map((fila) => ({
        categoriaId: fila.categoria_id,
        categoriaNombre: fila.categoria_nombre ?? 'Sin categoría',
        total: Number(fila.total),
        porcentaje: porcentaje(Number(fila.total), total),
      })),
    };
  }

  async exportar(usuarioId: string, dto: ReporteCategoriasDto) {
    const reporte = await this.categorias(usuarioId, dto);
    const lineas = ['Categoría,Total,Porcentaje'];
    for (const categoria of reporte.categorias) {
      lineas.push(`${csv(categoria.categoriaNombre)},${categoria.total.toFixed(2)},${categoria.porcentaje.toFixed(2)}`);
    }
    lineas.push(`"Total",${reporte.total.toFixed(2)},100.00`);
    const nombreArchivo = `reporte-${reporte.tipo.toLowerCase()}-${reporte.desde ?? 'inicio'}-${reporte.hasta ?? 'hoy'}.csv`;
    return { nombreArchivo, contenido: `\uFEFF${lineas.join('\n')}` };
  }
}
