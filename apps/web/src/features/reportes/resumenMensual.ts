import { nombreMes, sumarMeses } from '../../shared/format/fechas';
import { obtenerReporteCategorias } from './api';

export interface ResumenMes {
  /** Mes ISO, p. ej. "2026-11". */
  mes: string;
  /** Nombre corto para la gráfica, p. ej. "Nov". */
  etiqueta: string;
  ingresos: number;
  gastos: number;
}

function rangoDelMes(mes: string) {
  const [anio, numero] = mes.split('-').map(Number);
  const ultimoDia = new Date(anio, numero, 0).getDate();
  return { desde: `${mes}-01`, hasta: `${mes}-${String(ultimoDia).padStart(2, '0')}` };
}

/**
 * Ingresos y gastos totales de los `cantidad` meses que terminan en `mesFinal` (incluido), del más antiguo
 * al más reciente. Usa `/reportes/categorias` (P2-06), que ya suma los movimientos no eliminados del rango
 * y respeta los permisos del espacio.
 */
export async function obtenerResumenMensual(espacioId: string, mesFinal: string, cantidad = 6): Promise<ResumenMes[]> {
  const meses = Array.from({ length: cantidad }, (_, indice) => sumarMeses(mesFinal, indice - (cantidad - 1)));
  return Promise.all(meses.map(async (mes) => {
    const rango = rangoDelMes(mes);
    const [ingresos, gastos] = await Promise.all([
      obtenerReporteCategorias({ espacioId, ...rango, tipo: 'INGRESO' }),
      obtenerReporteCategorias({ espacioId, ...rango, tipo: 'GASTO' }),
    ]);
    return {
      mes,
      etiqueta: nombreMes(Number(mes.slice(5, 7)) - 1, 'short'),
      ingresos: ingresos.total,
      gastos: gastos.total,
    };
  }));
}
