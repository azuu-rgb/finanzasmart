/**
 * Único lugar donde se formatean fechas para mostrarlas (locale es-MX).
 * - Fechas de solo día ("2026-11-17") y de mes ("2026-11") se leen como fecha LOCAL, nunca UTC,
 *   para evitar el error de "un día antes" en zonas como America/Monterrey.
 * - Marcas de tiempo ISO con hora ("2026-11-17T06:00:00Z") se muestran en la zona del navegador.
 * - Lo que viaja a la API sigue en ISO; estas funciones solo producen texto para la persona.
 * - Una entrada inválida devuelve SIN_FECHA y nunca lanza.
 */
const LOCALE = 'es-MX';
export const SIN_FECHA = '—';

const SOLO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const SOLO_MES = /^(\d{4})-(\d{2})$/;
const MARCA_TIEMPO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

export type EntradaFecha = Date | string | null | undefined;

function fechaLocal(anio: number, mes: number, dia: number): Date | null {
  const fecha = new Date(anio, mes - 1, dia);
  fecha.setFullYear(anio); // años < 100 no se desplazan al siglo XX
  return fecha.getFullYear() === anio && fecha.getMonth() === mes - 1 && fecha.getDate() === dia ? fecha : null;
}

/** Convierte la entrada en Date o devuelve null si no es una fecha válida. */
export function aFecha(valor: EntradaFecha): Date | null {
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  if (typeof valor !== 'string') return null;
  const texto = valor.trim();
  const dia = SOLO_DIA.exec(texto);
  if (dia) return fechaLocal(Number(dia[1]), Number(dia[2]), Number(dia[3]));
  const mes = SOLO_MES.exec(texto);
  if (mes) return fechaLocal(Number(mes[1]), Number(mes[2]), 1);
  if (!MARCA_TIEMPO.test(texto)) return null;
  const fecha = new Date(texto);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function partes(fecha: Date, opciones: Intl.DateTimeFormatOptions) {
  // Se crea en cada llamada para respetar la zona horaria vigente del navegador.
  return Object.fromEntries(new Intl.DateTimeFormat(LOCALE, opciones).formatToParts(fecha).map((p) => [p.type, p.value]));
}

const mayuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase(LOCALE) + texto.slice(1);

/** "Noviembre 2026" */
export function formatearMes(valor: EntradaFecha): string {
  const fecha = aFecha(valor);
  if (!fecha) return SIN_FECHA;
  const p = partes(fecha, { month: 'long', year: 'numeric' });
  return `${mayuscula(p.month)} ${p.year}`;
}

/** "17 de noviembre de 2026" */
export function formatearFecha(valor: EntradaFecha): string {
  const fecha = aFecha(valor);
  if (!fecha) return SIN_FECHA;
  const p = partes(fecha, { day: 'numeric', month: 'long', year: 'numeric' });
  return `${p.day} de ${p.month} de ${p.year}`;
}

/** "17 nov 2026" (tablas, listas y móvil) */
export function formatearFechaCorta(valor: EntradaFecha): string {
  const fecha = aFecha(valor);
  if (!fecha) return SIN_FECHA;
  const p = partes(fecha, { day: 'numeric', month: 'short', year: 'numeric' });
  return `${p.day} ${p.month.replace(/\.$/, '')} ${p.year}`;
}

/** "14:30" en la zona del navegador */
export function formatearHora(valor: EntradaFecha): string {
  const fecha = aFecha(valor);
  if (!fecha) return SIN_FECHA;
  const p = partes(fecha, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${p.hour}:${p.minute}`;
}

/** "17 de noviembre de 2026, 14:30" */
export function formatearFechaHora(valor: EntradaFecha): string {
  const fecha = aFecha(valor);
  if (!fecha) return SIN_FECHA;
  return `${formatearFecha(fecha)}, ${formatearHora(fecha)}`;
}

/** Valor interno ISO de mes ("2026-11") para la API y los selectores. */
export function mesISO(fecha: Date = new Date()): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

/** Opciones para el selector de mes, de la más reciente a la más antigua. */
export function opcionesDeMes({ base = new Date(), adelante = 3, atras = 24, incluir }: {
  base?: Date; adelante?: number; atras?: number; incluir?: string;
} = {}): { valor: string; texto: string }[] {
  const opciones: { valor: string; texto: string }[] = [];
  for (let desplazamiento = adelante; desplazamiento >= -atras; desplazamiento -= 1) {
    const valor = mesISO(new Date(base.getFullYear(), base.getMonth() + desplazamiento, 1));
    opciones.push({ valor, texto: formatearMes(valor) });
  }
  if (incluir && aFecha(incluir) && !opciones.some((opcion) => opcion.valor === incluir)) {
    opciones.push({ valor: incluir, texto: formatearMes(incluir) });
    opciones.sort((a, b) => b.valor.localeCompare(a.valor));
  }
  return opciones;
}
