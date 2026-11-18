import { api } from '../../shared/http/client';

export type EstadoMeta = 'ACTIVA' | 'PAUSADA' | 'LOGRADA' | 'CANCELADA';

export interface Meta {
  id: string;
  nombre: string;
  descripcion: string | null;
  montoObjetivo: number;
  monedaCodigo: string;
  fechaLimite: string | null;
  estado: EstadoMeta;
  aportado: number;
  porcentaje: number;
  restante: number;
}

export interface MetaNueva {
  espacioId: string;
  nombre: string;
  descripcion?: string;
  montoObjetivo: number;
  fechaLimite: string;
}

export interface MetaCambios {
  nombre?: string;
  descripcion?: string;
  montoObjetivo?: number;
  fechaLimite?: string;
  estado?: Exclude<EstadoMeta, 'LOGRADA'>;
}

export interface Aporte {
  id: string;
  monto: number;
  fechaAporte: string;
  nota: string | null;
}

export interface MetaDetalle extends Meta {
  aportes: Aporte[];
}

export interface AporteNuevo {
  monto: number;
  fechaAporte?: string;
  nota?: string;
}

export interface AporteRegistrado {
  aporte: Aporte;
  meta: Meta;
  lograda: boolean;
}

export interface EventoReporteMeta {
  id: string;
  tipo: 'APORTE' | 'CREADA' | 'ACTUALIZADA' | 'LOGRADA';
  fecha: string;
  monto: number | null;
  integrante: string | null;
  acumuladoDespues: number | null;
  cambios: string[];
}

export interface ReporteMeta {
  meta: Meta & { creadaEn: string };
  resumen: {
    totalAportado: number;
    aportesRealizados: number;
    promedioPorAporte: number | null;
    ultimoAporte: string | null;
  };
  eventos: EventoReporteMeta[];
  eventosTotal: number;
  serieAportes: { fecha: string; acumulado: number }[];
}

export interface FiltrosReporteMetas {
  espacioId: string;
  metaId?: string;
  desde?: string;
  hasta?: string;
  estado?: 'ACTIVAS' | 'LOGRADAS' | 'TODAS';
  limite?: number;
}

export const listarMetas = (espacioId: string) =>
  api<Meta[]>(`/metas?${new URLSearchParams({ espacioId })}`);

export const obtenerMeta = (metaId: string) => api<MetaDetalle>(`/metas/${metaId}`);

export const registrarAporte = (metaId: string, datos: AporteNuevo) =>
  api<AporteRegistrado>(`/metas/${metaId}/aportes`, { method: 'POST', json: datos });

export const crearMeta = (datos: MetaNueva) =>
  api<Meta>('/metas', { method: 'POST', json: datos });

export const editarMeta = (id: string, cambios: MetaCambios) =>
  api<Meta>(`/metas/${id}`, { method: 'PATCH', json: cambios });

export const listarReportesMetas = (filtros: FiltrosReporteMetas) => {
  const parametros = new URLSearchParams({ espacioId: filtros.espacioId });
  if (filtros.metaId) parametros.set('metaId', filtros.metaId);
  if (filtros.desde) parametros.set('desde', filtros.desde);
  if (filtros.hasta) parametros.set('hasta', filtros.hasta);
  if (filtros.estado) parametros.set('estado', filtros.estado);
  if (filtros.limite) parametros.set('limite', String(filtros.limite));
  return api<ReporteMeta[]>(`/metas/reportes?${parametros}`);
};
