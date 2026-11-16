import { z } from 'zod';

const MENSAJE_MONTO = 'El objetivo debe ser mayor a cero';
const MENSAJE_FECHA = 'La fecha límite debe ser futura';
const MENSAJE_APORTE = 'El monto debe ser mayor a cero';
const MENSAJE_FECHA_APORTE = 'La fecha del aporte no puede ser futura';

function hoyEnMexico() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valores = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

export function hoyMeta() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const valores = Object.fromEntries(partes.map((parte) => [parte.type, parte.value]));
  return `${valores.year}-${valores.month}-${valores.day}`;
}

function fechaValida(fecha: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha)
    && !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))
    && new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha
    && fecha > hoyEnMexico();
}

export function fechaMinimaMeta() {
  const manana = new Date(`${hoyEnMexico()}T12:00:00Z`);
  manana.setUTCDate(manana.getUTCDate() + 1);
  return manana.toISOString().slice(0, 10);
}

const montoSchema = z.string().trim().min(1, MENSAJE_MONTO)
  .refine((valor) => {
    const monto = Number(valor);
    return Number.isFinite(monto) && monto > 0
      && monto <= 999999999999.99
      && Math.round(monto * 100) / 100 === monto;
  }, MENSAJE_MONTO);

const fechaSchema = z.string().min(1, MENSAJE_FECHA)
  .refine(fechaValida, MENSAJE_FECHA);

export const metaSchema = z.object({
  nombre: z.string().trim().min(1, 'El nombre es obligatorio').max(80, 'El nombre no puede exceder 80 caracteres'),
  montoObjetivo: montoSchema,
  fechaLimite: fechaSchema,
  descripcion: z.string().trim().max(200, 'La descripción no puede exceder 200 caracteres'),
});

export const editarMetaSchema = metaSchema.pick({ nombre: true, montoObjetivo: true, fechaLimite: true });

const aporteMontoSchema = z.string().trim().min(1, MENSAJE_APORTE)
  .refine((valor) => {
    const monto = Number(valor);
    return Number.isFinite(monto) && monto > 0
      && monto <= 999999999999.99
      && Math.round(monto * 100) / 100 === monto;
  }, MENSAJE_APORTE);

function fechaAporteValida(fecha: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(fecha)
    && !Number.isNaN(Date.parse(`${fecha}T00:00:00Z`))
    && new Date(`${fecha}T00:00:00Z`).toISOString().slice(0, 10) === fecha
    && fecha <= hoyMeta();
}

export const aporteSchema = z.object({
  monto: aporteMontoSchema,
  fechaAporte: z.string().optional().default(hoyMeta())
    .refine((fecha) => fecha === '' || fechaAporteValida(fecha), MENSAJE_FECHA_APORTE),
  nota: z.string().max(200, 'La nota no puede exceder 200 caracteres'),
});

export type MetaFormulario = z.infer<typeof metaSchema>;
export type EditarMetaFormulario = z.infer<typeof editarMetaSchema>;
export type AporteFormulario = z.infer<typeof aporteSchema>;
