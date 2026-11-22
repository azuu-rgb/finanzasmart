import { api } from '../../shared/http/client';

export type TipoReporte = 'GASTO' | 'INGRESO';

export interface CategoriaReporte {
  categoriaId: string | null;
  categoriaNombre: string;
  total: number;
  porcentaje: number;
}

export interface ReporteCategorias {
  desde: string | null;
  hasta: string | null;
  tipo: TipoReporte;
  total: number;
  categorias: CategoriaReporte[];
}

export interface FiltrosReporte {
  espacioId: string;
  desde?: string;
  hasta?: string;
  tipo?: TipoReporte;
}

export const obtenerReporteCategorias = (filtros: FiltrosReporte) => {
  const parametros = new URLSearchParams({ espacioId: filtros.espacioId });
  if (filtros.desde) parametros.set('desde', filtros.desde);
  if (filtros.hasta) parametros.set('hasta', filtros.hasta);
  if (filtros.tipo) parametros.set('tipo', filtros.tipo);
  return api<ReporteCategorias>(`/reportes/categorias?${parametros}`);
};

export const exportarReporte = (filtros: FiltrosReporte) =>
  api<{ nombreArchivo: string; contenido: string }>('/reportes/exportar', { method: 'POST', json: filtros });
