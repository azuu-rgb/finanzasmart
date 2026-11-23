import { fechaHoyMexico } from '../../src/modules/consejos/application/consejos.service';
import { DatosFinancieros, validarConsejos } from '../../src/modules/consejos/domain/consejos';
import { consejosPorReglas } from '../../src/modules/consejos/domain/reglas';
import { interpretarRespuestaGemini } from '../../src/modules/consejos/infrastructure/gemini.cliente';

const datos = (o: Partial<DatosFinancieros> = {}): DatosFinancieros => ({
  moneda: 'MXN',
  hoy: '2026-11-20',
  alcance: 'ESPACIO',
  meses: [
    { mes: '2026-09', ingresos: 10000, gastos: 6000 },
    { mes: '2026-10', ingresos: 10000, gastos: 7000 },
    { mes: '2026-11', ingresos: 10000, gastos: 8000 },
  ],
  gastoPorCategoria: [
    { categoria: 'Alimentación', mesActual: 3000, promedioMesesAnteriores: 2800 },
    { categoria: 'Entretenimiento', mesActual: 1500, promedioMesesAnteriores: 1000 },
  ],
  presupuestos: [{ categoria: 'Entretenimiento', limite: 1200, gastado: 1500, porcentajeConsumo: 125, umbral: 80 }],
  metas: [{ nombre: 'Viaje', objetivo: 5000, aportado: 1000, fechaLimite: null }],
  ...o,
});

describe('validarConsejos', () => {
  it('limpia, recorta y descarta lo que no tiene la forma esperada', () => {
    const r = validarConsejos({
      consejos: [
        { titulo: '  Ahorra   en comida ', mensaje: 'Cocina en casa.', categoria: 'Alimentación', ahorroMensualEstimado: 300.456 },
        { titulo: 'Sin mensaje' },
        'texto suelto',
        { titulo: 'Negativo', mensaje: 'x', categoria: '', ahorroMensualEstimado: -5 },
      ],
    });
    expect(r).toEqual([
      { titulo: 'Ahorra en comida', mensaje: 'Cocina en casa.', categoria: 'Alimentación', ahorroMensualEstimado: 300.46 },
      { titulo: 'Negativo', mensaje: 'x', categoria: null, ahorroMensualEstimado: null },
    ]);
  });

  it('devuelve como máximo 5 consejos y tolera entradas inválidas', () => {
    const muchos = Array.from({ length: 8 }, (_, i) => ({ titulo: `T${i}`, mensaje: 'm' }));
    expect(validarConsejos({ consejos: muchos })).toHaveLength(5);
    expect(validarConsejos(null)).toEqual([]);
    expect(validarConsejos({ consejos: 'no' })).toEqual([]);
  });
});

describe('interpretarRespuestaGemini', () => {
  const respuesta = (text: string, finishReason = 'STOP') => ({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });

  it('lee el JSON del candidato, incluso envuelto en bloque de código', () => {
    const json = JSON.stringify({ consejos: [{ titulo: 'T', mensaje: 'M', categoria: null, ahorroMensualEstimado: 100 }] });
    expect(interpretarRespuestaGemini(respuesta(json))).toHaveLength(1);
    expect(interpretarRespuestaGemini(respuesta('```json\n' + json + '\n```'))).toHaveLength(1);
  });

  it('falla si la respuesta viene bloqueada, cortada, vacía o sin JSON', () => {
    expect(() => interpretarRespuestaGemini({ promptFeedback: { blockReason: 'SAFETY' } })).toThrow('bloqueó');
    expect(() => interpretarRespuestaGemini({ candidates: [] })).toThrow('candidatos');
    expect(() => interpretarRespuestaGemini(respuesta('{"consejos":[', 'MAX_TOKENS'))).toThrow('MAX_TOKENS');
    expect(() => interpretarRespuestaGemini(respuesta('hola'))).toThrow('JSON');
    expect(() => interpretarRespuestaGemini(respuesta('{"consejos":[]}'))).toThrow('consejos válidos');
  });
});

describe('consejosPorReglas', () => {
  it('propone recortar la categoría mayor, avisa de subidas, presupuestos y aparta para metas', () => {
    const r = consejosPorReglas(datos());
    expect(r.map((x) => x.titulo)).toEqual([
      'Recorta 10 % en Alimentación',
      'Tu gasto en Entretenimiento subió 50 %',
      'Te pasaste del presupuesto de Entretenimiento',
      'Aparta dinero para «Viaje»',
    ]);
    expect(r[0].ahorroMensualEstimado).toBe(300);
    expect(r[1].ahorroMensualEstimado).toBe(500);
    expect(r[3]).toMatchObject({ ahorroMensualEstimado: 1000 });
    expect(r[3].mensaje).toContain('4 meses');
  });

  it('avisa cuando los gastos del mes superan a los ingresos', () => {
    const r = consejosPorReglas(datos({
      meses: [{ mes: '2026-11', ingresos: 1000, gastos: 1500 }], presupuestos: [], metas: [],
    }));
    expect(r.at(-1)?.titulo).toBe('Este mes gastas más de lo que ingresas');
  });
});

describe('fechaHoyMexico', () => {
  it('usa la zona de la Ciudad de México', () => {
    expect(fechaHoyMexico(new Date('2026-11-21T03:00:00Z'))).toBe('2026-11-20');
    expect(fechaHoyMexico(new Date('2026-11-21T07:00:00Z'))).toBe('2026-11-21');
  });
});
