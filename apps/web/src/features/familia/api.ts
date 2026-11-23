import { api } from '../../shared/http/client';

export type RolFamilia = 'ADMIN' | 'EDITOR' | 'LECTOR';
export type RolInvitacion = Exclude<RolFamilia, 'ADMIN'>;

export interface MiembroFamilia {
  usuarioId: string;
  nombres: string;
  apellidos: string;
  rol: RolFamilia;
  unidoEn: string;
}

export interface InvitacionPendiente {
  id: string;
  correo: string;
  rol: RolInvitacion;
  creadaEn: string;
  expiraEn: string;
}

export interface Familia {
  id: string;
  nombre: string;
  miRol: RolFamilia;
  miembros: MiembroFamilia[];
  invitacionesPendientes: InvitacionPendiente[];
}

export interface InvitacionPublica {
  familia: string;
  rol: RolInvitacion;
  correoEnmascarado: string;
  estado: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'EXPIRADA' | 'CANCELADA';
  expiraEn: string;
}

export const crearFamilia = (nombre: string) =>
  api<{ id: string; nombre: string }>('/familias', { method: 'POST', json: { nombre } });

export const obtenerFamilia = (id: string) => api<Familia>(`/familias/${id}`);

export const invitar = (familiaId: string, datos: { correo: string; rol: RolInvitacion }) =>
  api<{ id: string; correo: string; rol: RolInvitacion; expiraEn: string; correoEnviado?: false }>(
    `/familias/${familiaId}/invitaciones`,
    { method: 'POST', json: datos },
  );

export const cancelarInvitacion = (familiaId: string, invitacionId: string) =>
  api<void>(`/familias/${familiaId}/invitaciones/${invitacionId}/cancelar`, { method: 'POST' });

export const verInvitacion = (token: string) => api<InvitacionPublica>(`/invitaciones/${encodeURIComponent(token)}`);

export const aceptarInvitacion = (token: string) =>
  api<{ familiaId: string; familia: string; rol: RolInvitacion }>(
    `/invitaciones/${encodeURIComponent(token)}/aceptar`,
    { method: 'POST' },
  );

export interface PresupuestoResumen {
  id: string;
  categoriaId: string;
  categoriaNombre: string;
  limite: number;
  gastado: number;
  porcentajeConsumo: number;
}

export interface ResumenFamiliar {
  mes: string;
  monedaCodigo: string;
  nombre: string;
  saldo: number;
  ingresos: number;
  gastos: number;
  aportes: number;
  presupuestos: PresupuestoResumen[];
  porIntegrante: { usuarioId: string; nombre: string; total: number }[];
}

export const obtenerResumenFamiliar = (id: string) => api<ResumenFamiliar>(`/familias/${id}/resumen`);

export const unirseFamilia = (codigo: string) =>
  api<{ familiaId: string; familia: string; rol: RolFamilia; yaEraMiembro?: boolean }>(
    '/familias/unirse',
    { method: 'POST', json: { codigo } },
  );
