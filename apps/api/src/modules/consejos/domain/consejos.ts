/** Resumen financiero que se usa para generar consejos. Solo totales: sin nombres de personas ni correos. */
export interface DatosFinancieros {
  moneda: string;
  /** Hoy en America/Mexico_City (YYYY-MM-DD). */
  hoy: string;
  /** "ESPACIO" = todos los movimientos; "SOLO_PROPIOS" = solo los de la persona (EDITOR en familia). */
  alcance: 'ESPACIO' | 'SOLO_PROPIOS';
  /** Últimos 3 meses, del más antiguo al actual (el actual va incompleto). */
  meses: { mes: string; ingresos: number; gastos: number }[];
  /** Gasto por categoría: mes actual y promedio de los 2 meses anteriores. */
  gastoPorCategoria: { categoria: string; mesActual: number; promedioMesesAnteriores: number }[];
  presupuestos: { categoria: string; limite: number; gastado: number; porcentajeConsumo: number; umbral: number }[];
  metas: { nombre: string; objetivo: number; aportado: number; fechaLimite: string | null }[];
}

export interface Consejo {
  titulo: string;
  mensaje: string;
  categoria: string | null;
  /** Ahorro mensual estimado en la moneda del espacio, si aplica. */
  ahorroMensualEstimado: number | null;
}

export const MAX_CONSEJOS = 5;

const texto = (valor: unknown, maximo: number) =>
  typeof valor === 'string' && valor.trim() ? valor.trim().replace(/\s+/g, ' ').slice(0, maximo) : null;

/** Valida y limpia lo que devuelve el modelo; descarta lo que no tenga la forma esperada. */
export function validarConsejos(entrada: unknown): Consejo[] {
  const lista = entrada && typeof entrada === 'object' && Array.isArray((entrada as { consejos?: unknown }).consejos)
    ? (entrada as { consejos: unknown[] }).consejos
    : [];
  const consejos: Consejo[] = [];
  for (const item of lista) {
    if (!item || typeof item !== 'object') continue;
    const registro = item as Record<string, unknown>;
    const titulo = texto(registro.titulo, 80);
    const mensaje = texto(registro.mensaje, 400);
    if (!titulo || !mensaje) continue;
    const ahorro = registro.ahorroMensualEstimado;
    consejos.push({
      titulo,
      mensaje,
      categoria: texto(registro.categoria, 60),
      ahorroMensualEstimado: typeof ahorro === 'number' && Number.isFinite(ahorro) && ahorro > 0
        ? Math.round(ahorro * 100) / 100 : null,
    });
    if (consejos.length === MAX_CONSEJOS) break;
  }
  return consejos;
}
