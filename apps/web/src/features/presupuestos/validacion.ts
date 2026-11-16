import { z } from 'zod';

const MENSAJE_MONTO = 'Escribe un monto mayor a cero';

export const presupuestoSchema = z.object({
  categoriaId: z.string().min(1, 'Elige una categoría'),
  limite: z.string().trim().min(1, MENSAJE_MONTO)
    .refine((valor) => {
      const monto = Number(valor);
      return Number.isFinite(monto) && monto > 0
        && monto <= 999999999999.99
        && Math.round(monto * 100) / 100 === monto;
    }, MENSAJE_MONTO),
  umbralAlertaPct: z.string().optional().default('90')
    .refine((valor) => valor === '' || (Number.isInteger(Number(valor)) && Number(valor) >= 1 && Number(valor) <= 100)),
});

export const limiteSchema = z.object({
  limite: presupuestoSchema.shape.limite,
});

export type PresupuestoFormulario = z.infer<typeof presupuestoSchema>;
