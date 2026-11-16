import { vi } from 'vitest';
import { api, setAccessToken } from '../../src/shared/http/client';

vi.mock('../../src/lib/config/config', () => ({ config: () => ({ apiBaseUrl: '/api' }) }));
const resp = (status: number, cuerpo: unknown) => new Response(status === 204 ? null : JSON.stringify(cuerpo), { status });

beforeEach(() => { setAccessToken('viejo'); vi.restoreAllMocks(); });

describe('cliente HTTP · 401', () => {
  it('un 401 de negocio (contraseña actual incorrecta) NO renueva la sesión ni reintenta', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(resp(401, { codigo: 'CONTRASENA_ACTUAL_INCORRECTA', mensaje: 'x' }));
    await expect(api('/perfil/contrasena', { method: 'POST', json: {} })).rejects.toMatchObject({ status: 401, codigo: 'CONTRASENA_ACTUAL_INCORRECTA' });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('un token vencido (NO_AUTENTICADO) se renueva y se reintenta una vez', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(resp(401, { codigo: 'NO_AUTENTICADO', mensaje: 'x' }))
      .mockResolvedValueOnce(resp(200, { accessToken: 'nuevo' }))
      .mockResolvedValueOnce(resp(200, { ok: true }));
    await expect(api('/perfil')).resolves.toEqual({ ok: true });
    expect(f.mock.calls.map((c) => c[0])).toEqual(['/api/perfil', '/api/auth/refresh', '/api/perfil']);
  });
});
