import { api } from '../../shared/http/client';

export interface HistoricoMes {
  mes: string;
  gasto: number;
}

export interface ProyeccionMes {
  mes: string;
  gastoProyectado: number;
}

export interface ProyeccionDisponible {
  disponible: true;
  promedioMensual: number;
  historico: HistoricoMes[];
  proyeccion: ProyeccionMes[];
  resumen: string;
}

export interface ProyeccionNoDisponible {
  disponible: false;
  diasFaltantes: number;
  mensaje: string;
}

export type Proyeccion = ProyeccionDisponible | ProyeccionNoDisponible;

export type Severidad = 'INFO' | 'AVISO' | 'CRITICA';

export interface Recomendacion {
  id: string;
  tipo: string;
  severidad: Severidad;
  titulo: string;
  mensaje: string;
  evidencia: Record<string, unknown> | null;
  generadaEn: string;
}

export interface RecomendacionesDisponible {
  disponible: true;
  recomendaciones: Recomendacion[];
}

export interface RecomendacionesNoDisponible {
  disponible: false;
  diasFaltantes: number;
  mensaje: string;
  recomendaciones: [];
}

export type Recomendaciones = RecomendacionesDisponible | RecomendacionesNoDisponible;

export const obtenerProyeccion = (espacioId: string, meses = 3) =>
  api<Proyeccion>(`/analisis/proyeccion?${new URLSearchParams({ espacioId, meses: String(meses) })}`);

export const obtenerRecomendaciones = (espacioId: string) =>
  api<Recomendaciones>(`/analisis/recomendaciones?${new URLSearchParams({ espacioId })}`);

export const descartarRecomendacion = (id: string) =>
  api<{ id: string; descartada: boolean }>(`/analisis/recomendaciones/${id}/descartar`, { method: 'PATCH' });
