import { describe, expect, it } from 'vitest';
import { rutaDeRetorno } from '../../src/features/auth/returnTo';

describe('rutaDeRetorno', () => {
  it.each(['//evil.com', 'https://evil.com', 'javascript:alert(1)', '\\\\evil.com', '/\\\\evil.com'])(
    'rechaza destinos externos o ambiguos: %s',
    (valor) => expect(rutaDeRetorno(valor)).toBe('/inicio'),
  );

  it('acepta una ruta interna', () => {
    expect(rutaDeRetorno('/invitaciones/abc')).toBe('/invitaciones/abc');
  });
});
