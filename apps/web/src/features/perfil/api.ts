import { api } from '../../shared/http/client';

export interface Perfil { correo: string; nombres: string; apellidos: string; telefono: string | null; monedaCodigo: string }
export interface PerfilCambios { nombres?: string; apellidos?: string; telefono?: string; monedaCodigo?: string }

export const obtenerPerfil = () => api<Perfil>('/perfil');
export const actualizarPerfil = (d: PerfilCambios) => api<Perfil>('/perfil', { method: 'PATCH', json: d });
export const cambiarContrasena = (actual: string, nueva: string) => api<void>('/perfil/contrasena', { method: 'POST', json: { actual, nueva } });
