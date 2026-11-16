import { config } from '../../lib/config/config';

export class ApiError extends Error {
  constructor(public status: number, public codigo: string, mensaje: string, public extra: Record<string, any> = {}) { super(mensaje); }
}

let accessToken: string | null = null;
let onSesionExpirada: () => void = () => undefined;
export const setAccessToken = (t: string | null) => { accessToken = t; };
export const setOnSesionExpirada = (f: () => void) => { onSesionExpirada = f; };

async function crudo(ruta: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.json !== undefined) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  return fetch(config().apiBaseUrl + ruta, {
    ...init, headers, credentials: 'include', body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });
}

async function leer<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const cuerpo = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detalles: string[] | undefined = cuerpo.detalles;
    throw new ApiError(r.status, cuerpo.codigo ?? 'ERROR', detalles?.join('. ') || cuerpo.mensaje || 'Ocurrió un error inesperado', cuerpo);
  }
  return cuerpo as T;
}

let renovacion: Promise<{ accessToken: string }> | null = null;
/** Una sola renovación a la vez: el refresh token rota en cada uso y una segunda llamada simultánea se tomaría como robo. */
export function renovarSesion(): Promise<{ accessToken: string }> {
  renovacion ??= api<{ accessToken: string }>('/auth/refresh', { method: 'POST' }, false).finally(() => { renovacion = null; });
  return renovacion;
}

/** Peticiones a la API; si el token de acceso expiró, intenta renovarlo una vez con la cookie de refresco. */
export async function api<T>(ruta: string, init: RequestInit & { json?: unknown } = {}, reintentar = true): Promise<T> {
  let r: Response;
  try { r = await crudo(ruta, init); }
  catch { throw new ApiError(0, 'SIN_CONEXION', 'No pudimos conectar con el servidor. Revisa tu conexión e inténtalo de nuevo'); }
  // Solo un token vencido se renueva; un 401 de negocio (p. ej. contraseña actual incorrecta) se muestra tal cual.
  if (r.status === 401 && reintentar && accessToken && !ruta.startsWith('/auth/') && (await r.clone().json().catch(() => ({}))).codigo === 'NO_AUTENTICADO') {
    try {
      const s = await renovarSesion();
      setAccessToken(s.accessToken);
      return api<T>(ruta, init, false);
    } catch { setAccessToken(null); onSesionExpirada(); }
  }
  return leer<T>(r);
}
