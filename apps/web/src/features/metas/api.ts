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

export const listarMetas = (espacioId: string) =>
  api<Meta[]>(`/metas?${new URLSearchParams({ espacioId })}`);

export const obtenerMeta = (metaId: string) => api<MetaDetalle>(`/metas/${metaId}`);

export const registrarAporte = (metaId: string, datos: AporteNuevo) =>
  api<AporteRegistrado>(`/metas/${metaId}/aportes`, { method: 'POST', json: datos });

export const crearMeta = (datos: MetaNueva) =>
  api<Meta>('/metas', { method: 'POST', json: datos });

export const editarMeta = (id: string, cambios: MetaCambios) =>
  api<Meta>(`/metas/${id}`, { method: 'PATCH', json: cambios });
