import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  formatearFecha, formatearFechaCorta, formatearFechaHora, formatearHora, formatearMes, mesISO, nombreMes, SIN_FECHA, sumarMeses,
} from '../../src/shared/format/fechas';

const zonaOriginal = process.env.TZ;
const usarZona = (zona: string) => { process.env.TZ = zona; };

beforeEach(() => usarZona('America/Monterrey'));
afterEach(() => { process.env.TZ = zonaOriginal; });

describe('formatearMes', () => {
  it.each([
    ['2026-01', 'Enero 2026'], ['2026-02', 'Febrero 2026'], ['2026-03', 'Marzo 2026'], ['2026-04', 'Abril 2026'],
    ['2026-05', 'Mayo 2026'], ['2026-06', 'Junio 2026'], ['2026-07', 'Julio 2026'], ['2026-08', 'Agosto 2026'],
    ['2026-09', 'Septiembre 2026'], ['2026-10', 'Octubre 2026'], ['2026-11', 'Noviembre 2026'], ['2026-12', 'Diciembre 2026'],
  ])('%s → %s', (entrada, esperado) => {
    expect(formatearMes(entrada)).toBe(esperado);
  });

  it('acepta fechas completas y objetos Date sin números de mes', () => {
    expect(formatearMes('2026-11-17')).toBe('Noviembre 2026');
    expect(formatearMes(new Date(2026, 10, 17))).toBe('Noviembre 2026');
  });
});

describe('fechas de solo día se leen como fecha local (sin "un día antes")', () => {
  it.each(['America/Monterrey', 'Pacific/Honolulu', 'Asia/Tokyo', 'UTC'])('en %s', (zona) => {
    usarZona(zona);
    expect(formatearFecha('2026-11-01')).toBe('1 de noviembre de 2026');
    expect(formatearFecha('2026-12-31')).toBe('31 de diciembre de 2026');
    expect(formatearFecha('2026-01-01')).toBe('1 de enero de 2026');
    expect(formatearMes('2026-11')).toBe('Noviembre 2026');
  });

  it('año bisiesto: 29 de febrero existe en 2028 y no en 2026', () => {
    expect(formatearFecha('2028-02-29')).toBe('29 de febrero de 2028');
    expect(formatearFecha('2026-02-29')).toBe(SIN_FECHA);
  });

  it('formato corto para tablas y listas', () => {
    expect(formatearFechaCorta('2026-11-17')).toBe('17 nov 2026');
    expect(formatearFechaCorta('2026-12-31')).toBe('31 dic 2026');
  });
});

describe('marcas de tiempo se muestran en la zona del navegador', () => {
  it('el mismo instante cambia de día según la zona', () => {
    const instante = '2026-11-01T03:00:00Z';
    usarZona('America/Monterrey');
    expect(formatearFecha(instante)).toBe('31 de octubre de 2026');
    expect(formatearHora(instante)).toBe('21:00');
    usarZona('Asia/Tokyo');
    expect(formatearFecha(instante)).toBe('1 de noviembre de 2026');
    expect(formatearFechaHora(instante)).toBe('1 de noviembre de 2026, 12:00');
  });
});

describe('entradas inválidas no lanzan', () => {
  it.each([null, undefined, '', '   ', 'hola', '2026-13', '2026-11-32', '17/11/2026', new Date('x')])('%s → —', (entrada) => {
    expect(() => formatearFecha(entrada)).not.toThrow();
    expect(formatearFecha(entrada)).toBe(SIN_FECHA);
    expect(formatearMes(entrada)).toBe(SIN_FECHA);
    expect(formatearFechaCorta(entrada)).toBe(SIN_FECHA);
    expect(formatearHora(entrada)).toBe(SIN_FECHA);
  });
});

describe('apoyos del selector de mes', () => {
  it('nombres de mes largos y cortos, con mayúscula y sin punto', () => {
    expect(nombreMes(0)).toBe('Enero');
    expect(nombreMes(10)).toBe('Noviembre');
    // Según los datos de idioma del motor puede ser "Sep" o "Sept"; lo importante es mayúscula y sin punto.
    expect(nombreMes(8, 'short')).toMatch(/^Sept?$/);
    expect(nombreMes(11, 'short')).toBe('Dic');
    expect(nombreMes(12)).toBe(SIN_FECHA);
  });

  it('suma y resta meses cruzando el año, sin lanzar con entradas inválidas', () => {
    expect(sumarMeses('2026-12', 1)).toBe('2027-01');
    expect(sumarMeses('2026-01', -1)).toBe('2025-12');
    expect(sumarMeses('2028-02', 12)).toBe('2029-02');
    expect(sumarMeses('hola', 1)).toBe('');
    expect(mesISO(new Date(2026, 0, 31))).toBe('2026-01');
  });
});
