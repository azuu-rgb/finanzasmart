import { z } from 'zod';
import { REGLAS_PASSWORD } from '../auth/validacion';

export const MONEDAS = [
  { codigo: 'MXN', nombre: 'Peso mexicano (MXN)' },
  { codigo: 'USD', nombre: 'Dólar estadounidense (USD)' },
  { codigo: 'EUR', nombre: 'Euro (EUR)' },
] as const;

export const perfilSchema = z.object({
  nombres: z.string().trim().min(1, 'Escribe tu nombre').max(80),
  apellidos: z.string().trim().min(1, 'Escribe tus apellidos').max(80),
  telefono: z.string().trim().min(8, 'Escribe tu teléfono a 10 dígitos').max(25, 'Teléfono inválido')
    .refine((t) => t.replace(/\D/g, '').length >= 10, 'Escribe tu teléfono a 10 dígitos'),
  monedaCodigo: z.string().regex(/^[A-Z]{3}$/, 'Elige una moneda'),
});
export type PerfilForm = z.infer<typeof perfilSchema>;

export const contrasenaSchema = z.object({
  actual: z.string().min(1, 'Escribe tu contraseña actual'),
  nueva: z.string().refine((p) => REGLAS_PASSWORD.every((r) => r.ok(p)), 'La contraseña no cumple los requisitos'),
  confirmar: z.string(),
}).superRefine((d, ctx) => {
  if (d.confirmar !== d.nueva) ctx.addIssue({ code: 'custom', path: ['confirmar'], message: 'Las contraseñas no coinciden' });
  if (d.nueva && d.nueva === d.actual) ctx.addIssue({ code: 'custom', path: ['nueva'], message: 'La nueva contraseña debe ser distinta a la actual' });
});
export type ContrasenaForm = z.infer<typeof contrasenaSchema>;
