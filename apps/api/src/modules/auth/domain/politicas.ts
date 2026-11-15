import { parsePhoneNumberFromString } from 'libphonenumber-js';

export const MAX_INTENTOS_LOGIN = 5;
export const BLOQUEO_MINUTOS = 15;
export const CODIGO_VIGENCIA_MIN = 10;
export const CODIGO_MAX_INTENTOS = 5;
export const REENVIO_ESPERA_SEG = 60;
export const ACCESS_TTL_SEG = 15 * 60;
export const REFRESH_TTL_DIAS = 30;
export const FAMILIA_CODIGO_DIAS = 7;

/** Mínimo 8 caracteres con mayúscula, minúscula y número. */
export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,72}$/;

/** Devuelve el teléfono en formato E.164 (+52...) o null si no es válido. Se asume México si no trae lada. */
export function normalizarTelefono(t: string): string | null {
  const p = parsePhoneNumberFromString(t.trim(), 'MX');
  return p?.isValid() ? p.number : null;
}
