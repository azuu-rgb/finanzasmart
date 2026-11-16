import { vi } from 'vitest';
import { codigoSchema, loginSchema, registroSchema } from '../../src/features/auth/validacion';

const base = { plan: 'INDIVIDUAL', familiaModo: 'NUEVA', nombres: 'Ana', apellidos: 'Pérez', correo: 'ana@correo.mx', telefono: '871 123 4567', password: 'Segura123', confirmar: 'Segura123' } as const;

describe('validación de formularios', () => {
  it('login: exige correo válido y contraseña', () => {
    expect(loginSchema.safeParse({ correo: 'x', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ correo: 'a@b.mx', password: '1' }).success).toBe(true);
  });
  it('registro individual válido', () => expect(registroSchema.safeParse(base).success).toBe(true));
  it('registro: contraseña débil o no coincidente', () => {
    expect(registroSchema.safeParse({ ...base, password: 'abc', confirmar: 'abc' }).success).toBe(false);
    const r = registroSchema.safeParse({ ...base, confirmar: 'Otra12345' });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].message).toBe('Las contraseñas no coinciden');
  });
  it('registro familiar con código exige formato de código', () => {
    const f = { ...base, plan: 'FAMILIAR', familiaModo: 'UNIRME' } as const;
    expect(registroSchema.safeParse({ ...f, codigoFamilia: '' }).success).toBe(false);
    expect(registroSchema.safeParse({ ...f, codigoFamilia: 'FAM-ABCD-2345' }).success).toBe(true);
    expect(registroSchema.safeParse({ ...f, codigoFamilia: 'abcd 2345' }).success).toBe(true);
  });
  it('código de verificación: 8 alfanuméricos, sin importar mayúsculas', () => {
    expect(codigoSchema.parse(' abcd2345 ')).toBe('ABCD2345');
    expect(codigoSchema.safeParse('ABC').success).toBe(false);
  });
});

describe('cliente HTTP', () => {
  it('renovaciones simultáneas comparten una sola petición', async () => {
    const { renovarSesion } = await import('../../src/shared/http/client');
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ accessToken: 't' }), { status: 200 }));
    vi.stubGlobal('fetch', f);
    const [a, b] = await Promise.all([renovarSesion(), renovarSesion()]);
    expect(f).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    vi.unstubAllGlobals();
  });
});
