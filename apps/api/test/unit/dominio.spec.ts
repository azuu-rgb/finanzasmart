import { generarCodigoFamilia, generarCodigoVerificacion, hashCodigo, normalizarCodigoFamilia } from '../../src/modules/auth/domain/codigos';
import { normalizarTelefono } from '../../src/modules/auth/domain/politicas';

describe('dominio de autenticación', () => {
  it('genera códigos de 8 caracteres sin caracteres ambiguos y con variedad', () => {
    const s = new Set(Array.from({ length: 200 }, generarCodigoVerificacion));
    expect(s.size).toBeGreaterThan(195);
    for (const c of s) expect(c).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });
  it('genera códigos de familia con formato FAM-XXXX-XXXX', () => {
    expect(generarCodigoFamilia()).toMatch(/^FAM-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
  });
  it('normaliza códigos de familia escritos de varias formas', () => {
    for (const x of ['fam-abcd-efgh', 'FAM ABCD EFGH', 'abcdefgh', ' famabcdefgh ']) expect(normalizarCodigoFamilia(x)).toBe('FAM-ABCD-EFGH');
  });
  it('el hash depende del usuario y de la pimienta y no distingue mayúsculas del código', () => {
    const h = hashCodigo('p', 'u1', 'ABCD2345');
    expect(h).toBe(hashCodigo('p', 'u1', ' abcd2345 '));
    expect(h).not.toBe(hashCodigo('p', 'u2', 'ABCD2345'));
    expect(h).not.toBe(hashCodigo('q', 'u1', 'ABCD2345'));
    expect(h).toHaveLength(64);
  });
  it('normaliza teléfonos a E.164 y rechaza los inválidos', () => {
    expect(normalizarTelefono('871 123 4567')).toBe('+528711234567');
    expect(normalizarTelefono('+1 415 555 2671')).toBe('+14155552671');
    expect(normalizarTelefono('123')).toBeNull();
  });
});
