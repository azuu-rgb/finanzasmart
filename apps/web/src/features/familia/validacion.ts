import { z } from 'zod';

export const correoFamiliaSchema = z.string().trim().min(1, 'Correo inválido').email('Correo inválido')
  .transform((correo) => correo.toLowerCase());

export const rolInvitacionSchema = z.enum(['EDITOR', 'LECTOR'], {
  errorMap: () => ({ message: 'Elige un rol válido' }),
});

export const nombreFamiliaSchema = z.string().trim()
  .min(1, 'El nombre de la familia es obligatorio')
  .max(80, 'El nombre de la familia no puede exceder 80 caracteres');

export const crearFamiliaSchema = z.object({ nombre: nombreFamiliaSchema });
export const invitarSchema = z.object({ correo: correoFamiliaSchema, rol: rolInvitacionSchema });

export const codigoFamiliaSchema = z.string().trim()
  .regex(/^FAM-[A-Z0-9]{4}-[A-Z0-9]{4}$/i, 'El código debe tener el formato FAM-XXXX-XXXX')
  .transform((codigo) => codigo.toUpperCase());

export const unirseSchema = z.object({ codigo: codigoFamiliaSchema });

export type CrearFamiliaFormulario = z.infer<typeof crearFamiliaSchema>;
export type InvitarFormulario = z.infer<typeof invitarSchema>;
export type UnirseFormulario = z.infer<typeof unirseSchema>;
