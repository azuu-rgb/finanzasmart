import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorNegocio } from '../../auth/application/errores';
import { EspacioQueryDto, ProyeccionQueryDto } from './dto';
import { AnalisisRepository } from '../infrastructure/analisis.repository';

const DIAS_HISTORIAL = 30;

function iso(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

function mesISO(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

function sumarDias(fecha: Date, dias: number): Date {
  const copia = new Date(fecha);
  copia.setDate(copia.getDate() + dias);
  return copia;
}

function sumarMeses(fecha: Date, meses: number): Date {
  return new Date(fecha.getFullYear(), fecha.getMonth() + meses, 1);
}

function diasEntre(desde: string, hasta: string): number {
  const a = new Date(`${desde}T00:00:00`);
  const b = new Date(`${hasta}T00:00:00`);
  return Math.floor((b.getTime() - a.getTime()) / 86400000);
}

function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}

@Injectable()
export class AnalisisService {
  constructor(private readonly repo: AnalisisRepository) {}

  async proyeccion(usuarioId: string, query: ProyeccionQueryDto) {
    const espacio = await this.repo.espacioAccesible(usuarioId, query.espacioId);
    if (!espacio) throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');

    const soloPropios = espacio.tipo === 'FAMILIAR' && !espacio.puedeVer;
    const hoy = new Date();
    const hoyISO = iso(hoy);
    const primera = await this.repo.primeraFechaGasto(espacio.id, soloPropios, usuarioId);
    const diasHistorial = primera ? Math.max(0, diasEntre(primera, hoyISO)) : 0;
    if (diasHistorial < DIAS_HISTORIAL) {
      const faltantes = DIAS_HISTORIAL - diasHistorial;
      return {
        disponible: false,
        diasFaltantes: faltantes,
        mensaje: `Necesitas al menos ${DIAS_HISTORIAL} días de historial; te faltan ${faltantes}.`,
      };
    }

    const mesesBase = Math.max(1, Math.min(3, Math.floor(diasHistorial / 30)));
    const inicioBase = new Date(hoy.getFullYear(), hoy.getMonth() - (mesesBase - 1), 1);
    const filas = await this.repo.gastoPorMes(espacio.id, iso(inicioBase), hoyISO, soloPropios, usuarioId);
    const totalBase = filas.reduce((suma, fila) => suma + Number(fila.total), 0);
    const promedioMensual = redondear(totalBase / mesesBase);
    const meses = query.meses ?? 3;
    const proyeccion = Array.from({ length: meses }, (_, indice) => ({
      mes: mesISO(sumarMeses(hoy, indice + 1)),
      gastoProyectado: promedioMensual,
    }));

    return {
      disponible: true,
      promedioMensual,
      historico: filas.map((fila) => ({ mes: fila.mes, gasto: Number(fila.total) })),
      proyeccion,
      resumen: `Con base en tu promedio de los últimos ${mesesBase} mes${mesesBase === 1 ? '' : 'es'}, se proyecta un gasto de ${promedioMensual.toFixed(2)} al mes.`,
    };
  }

  async recomendaciones(usuarioId: string, query: EspacioQueryDto) {
    const espacio = await this.repo.espacioAccesible(usuarioId, query.espacioId);
    if (!espacio) throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'ESPACIO_NO_ENCONTRADO', 'No encontramos el espacio');

    const soloPropios = espacio.tipo === 'FAMILIAR' && !espacio.puedeVer;
    const hoy = new Date();
    const hoyISO = iso(hoy);
    const primera = await this.repo.primeraFechaGasto(espacio.id, soloPropios, usuarioId);
    const diasHistorial = primera ? Math.max(0, diasEntre(primera, hoyISO)) : 0;
    if (diasHistorial < DIAS_HISTORIAL) {
      const faltantes = DIAS_HISTORIAL - diasHistorial;
      return {
        disponible: false,
        diasFaltantes: faltantes,
        mensaje: `Necesitas al menos ${DIAS_HISTORIAL} días de movimientos; te faltan ${faltantes}.`,
        recomendaciones: [],
      };
    }

    const desdeActual = iso(sumarDias(hoy, -29));
    const desdeAnterior = iso(sumarDias(hoy, -59));
    const hastaAnterior = iso(sumarDias(hoy, -30));
    const [actuales, anteriores] = await Promise.all([
      this.repo.gastoPorCategoria(espacio.id, desdeActual, hoyISO, soloPropios, usuarioId),
      this.repo.gastoPorCategoria(espacio.id, desdeAnterior, hastaAnterior, soloPropios, usuarioId),
    ]);
    const anterioresPorCategoria = new Map(anteriores.map((fila) => [fila.categoria_id, Number(fila.total)]));

    for (const fila of actuales) {
      const categoriaId = fila.categoria_id;
      if (!categoriaId) continue;
      const actual = Number(fila.total);
      const anterior = anterioresPorCategoria.get(categoriaId) ?? 0;
      if (anterior <= 0 || actual <= anterior) continue;
      const variacion = redondear((actual - anterior) / anterior * 100);
      if (variacion < 20) continue;
      if (await this.repo.existeRecomendacionCategoria(espacio.id, categoriaId)) continue;
      const categoria = fila.categoria_nombre ?? 'Sin categoría';
      await this.repo.crearRecomendacion({
        espacioId: espacio.id,
        severidad: variacion >= 50 ? 'CRITICA' : 'AVISO',
        titulo: `Reduce un 10 % tu gasto en ${categoria}`,
        mensaje: `Tu gasto en ${categoria} subió ${variacion} % respecto a los 30 días anteriores.`,
        evidencia: { categoriaId, categoria, actual, anterior, variacionPct: variacion },
      });
    }

    await this.repo.marcarVistas(espacio.id);
    const recomendaciones = await this.repo.listarRecomendaciones(espacio.id);
    return {
      disponible: true,
      recomendaciones: recomendaciones.map((fila) => ({
        id: fila.id,
        tipo: fila.tipo,
        severidad: fila.severidad,
        titulo: fila.titulo,
        mensaje: fila.mensaje,
        evidencia: fila.evidencia,
        generadaEn: fila.generada_en,
      })),
    };
  }

  async descartar(usuarioId: string, id: string) {
    const recomendacion = await this.repo.obtenerRecomendacionAccesible(usuarioId, id);
    if (!recomendacion) {
      throw new ErrorNegocio(HttpStatus.NOT_FOUND, 'RECOMENDACION_NO_ENCONTRADA', 'No encontramos la recomendación');
    }
    await this.repo.descartar(id);
    return { id, descartada: true };
  }
}
