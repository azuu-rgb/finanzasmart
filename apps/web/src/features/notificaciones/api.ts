import { api } from '../../shared/http/client';

export interface Notificacion {
  id: string;
  tipo: string;
  titulo: string;
  mensaje: string;
  entidadTipo: string | null;
  entidadId: string | null;
  creadaEn: string;
  leida: boolean;
}

export interface ListadoNotificaciones {
  items: Notificacion[];
  noLeidas: number;
}

export const listarNotificaciones = () => api<ListadoNotificaciones>('/notificaciones');

export const marcarNotificacionLeida = (id: string) =>
  api<{ id: string; leida: boolean }>(`/notificaciones/${id}/leida`, { method: 'PATCH' });
