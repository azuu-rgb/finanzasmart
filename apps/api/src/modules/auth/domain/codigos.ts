import { createHmac, randomInt, timingSafeEqual } from 'crypto';

// Sin caracteres ambiguos (0/O, 1/I/L) para que sea fácil de dictar o copiar.
const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generarCadena(largo: number): string {
  let s = '';
  for (let i = 0; i < largo; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}

/** Código de verificación de correo: 8 caracteres alfanuméricos. */
export const generarCodigoVerificacion = () => generarCadena(8);

/** Código de unión a familia con formato FAM-XXXX-XXXX. */
export const generarCodigoFamilia = () => `FAM-${generarCadena(4)}-${generarCadena(4)}`;

export function normalizarCodigo(c: string): string {
  return c.trim().toUpperCase().replace(/\s+/g, '');
}

export function normalizarCodigoFamilia(c: string): string {
  const s = normalizarCodigo(c).replace(/-/g, '').replace(/^FAM/, '');
  return s.length === 8 ? `FAM-${s.slice(0, 4)}-${s.slice(4)}` : normalizarCodigo(c);
}

/** HMAC con "pimienta" del servidor y el usuario: un código no sirve para otro usuario y en BD solo queda el hash. */
export function hashCodigo(pepper: string, usuarioId: string, codigo: string): string {
  return createHmac('sha256', pepper).update(`${usuarioId}:${normalizarCodigo(codigo)}`).digest('hex');
}

export function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
