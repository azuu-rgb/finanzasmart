import { z } from 'zod';

const MENSAJE_MONTO = 'Escribe un monto mayor a cero';

const monto = z.string().trim().min(1, MENSAJE_MONTO)
  .refine((valor) => {
    const numero = Number(valor);
    return Number.isFinite(numero) && numero > 0
      && numero <= 999999999999.99
      && Math.round(numero * 100) / 100 === numero;
  }, MENSAJE_MONTO);

export const movimientoSchema = z.object({
  tipo: z.enum(['GASTO', 'INGRESO']),
  monto,
  categoriaId: z.string().min(1, 'Elige una categoría'),
  cuentaId: z.string().min(1, 'Elige una cuenta'),
  fechaOperacion: z.string().min(1, 'Elige una fecha')
    .refine((valor) => /^\d{4}-\d{2}-\d{2}$/.test(valor) && valor <= hoyISO(), 'La fecha no puede ser futura'),
  descripcion: z.string().max(200, 'La descripción no puede exceder 200 caracteres').default(''),
  notas: z.string().max(1000, 'Las notas no pueden exceder 1000 caracteres').default(''),
});

export const editarMovimientoSchema = movimientoSchema.omit({ tipo: true });

export type MovimientoFormulario = z.infer<typeof movimientoSchema>;
export type EditarMovimientoFormulario = z.infer<typeof editarMovimientoSchema>;

/** Fecha local de hoy en ISO (YYYY-MM-DD), sin pasar por UTC. */
export function hoyISO(): string {
  const fecha = new Date();
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}
