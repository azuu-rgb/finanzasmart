import { z } from 'zod';

export const REGLAS_PASSWORD = [
  { id: 'largo', texto: 'Al menos 8 caracteres', ok: (p: string) => p.length >= 8 && p.length <= 72 },
  { id: 'mayus', texto: 'Una mayúscula', ok: (p: string) => /[A-Z]/.test(p) },
  { id: 'minus', texto: 'Una minúscula', ok: (p: string) => /[a-z]/.test(p) },
  { id: 'num', texto: 'Un número', ok: (p: string) => /\d/.test(p) },
] as const;

const correo = z.string().trim().min(1, 'Escribe tu correo').email('Correo inválido');

export const loginSchema = z.object({
  correo,
  password: z.string().min(1, 'Escribe tu contraseña'),
});
export type LoginForm = z.infer<typeof loginSchema>;

export const registroSchema = z.object({
  plan: z.enum(['INDIVIDUAL', 'FAMILIAR']),
  familiaModo: z.enum(['NUEVA', 'UNIRME']),
  nombreFamilia: z.string().trim().max(80).optional(),
  codigoFamilia: z.string().trim().optional(),
  nombres: z.string().trim().min(1, 'Escribe tu nombre').max(80),
  apellidos: z.string().trim().min(1, 'Escribe tus apellidos').max(80),
  correo,
  telefono: z.string().trim().min(8, 'Escribe tu teléfono a 10 dígitos').max(25, 'Teléfono inválido')
    .refine((t) => (t.replace(/\D/g, '').length >= 10), 'Escribe tu teléfono a 10 dígitos'),
  password: z.string().refine((p) => REGLAS_PASSWORD.every((r) => r.ok(p)), 'La contraseña no cumple los requisitos'),
  confirmar: z.string(),
}).superRefine((d, ctx) => {
  if (d.confirmar !== d.password) ctx.addIssue({ code: 'custom', path: ['confirmar'], message: 'Las contraseñas no coinciden' });
  if (d.plan === 'FAMILIAR' && d.familiaModo === 'UNIRME' && !/^(FAM)?[-\s]?[A-Za-z0-9]{4}[-\s]?[A-Za-z0-9]{4}$/.test(d.codigoFamilia ?? ''))
    ctx.addIssue({ code: 'custom', path: ['codigoFamilia'], message: 'Escribe el código de familia (FAM-XXXX-XXXX)' });
});
export type RegistroForm = z.infer<typeof registroSchema>;

export const codigoSchema = z.string().transform((s) => s.trim().toUpperCase()).pipe(z.string().regex(/^[A-Z0-9]{8}$/, 'El código tiene 8 caracteres'));
