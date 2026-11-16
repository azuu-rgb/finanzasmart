import { api, renovarSesion } from '../../shared/http/client';

export interface Usuario { id: string; correo: string; nombres: string; apellidos: string }
export interface Espacio { id: string; tipo: 'PERSONAL' | 'FAMILIAR'; moneda: string; familia_id?: string | null; familia_nombre: string | null; rol: string | null; codigo_familia: string | null }
export interface Contexto { usuario: Usuario & { telefono: string | null }; espacios: Espacio[] }
export interface Sesion { accessToken: string; expiresIn: number; usuario: Usuario }
export interface SesionVerificada extends Sesion { contexto: Contexto; avisoFamilia?: string }

export interface RegistroPayload {
  nombres: string; apellidos: string; correo: string; telefono: string; password: string;
  plan: 'INDIVIDUAL' | 'FAMILIAR'; nombreFamilia?: string; codigoFamilia?: string;
}

export const registrar = (d: RegistroPayload) => api<{ mensaje: string; correo: string; vigenciaMinutos: number }>('/auth/registro', { method: 'POST', json: d });
export const verificar = (correo: string, codigo: string) => api<SesionVerificada>('/auth/verificar', { method: 'POST', json: { correo, codigo } });
export const reenviarCodigo = (correo: string) => api<{ mensaje: string }>('/auth/reenviar-codigo', { method: 'POST', json: { correo } });
export const iniciarSesion = (correo: string, password: string) => api<Sesion>('/auth/login', { method: 'POST', json: { correo, password } });
export const refrescarSesion = () => renovarSesion() as Promise<Sesion>;
export const cerrarSesion = () => api<void>('/auth/logout', { method: 'POST' });
export const miContexto = () => api<Contexto>('/auth/yo');
