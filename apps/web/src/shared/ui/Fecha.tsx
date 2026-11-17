import {
  aFecha, EntradaFecha, formatearFecha, formatearFechaCorta, formatearFechaHora, formatearMes, SIN_FECHA,
} from '../format/fechas';

const FORMATOS = { larga: formatearFecha, corta: formatearFechaCorta, mes: formatearMes, hora: formatearFechaHora };

/** Fecha visible con la tipografía compartida (.fecha) y su valor ISO en `dateTime`. */
export function Fecha({ valor, formato = 'corta', vacio = SIN_FECHA }: {
  valor: EntradaFecha;
  formato?: keyof typeof FORMATOS;
  vacio?: string;
}) {
  const fecha = aFecha(valor);
  if (!fecha) return <span className="fecha">{vacio}</span>;
  const iso = typeof valor === 'string' ? valor : fecha.toISOString();
  return <time className="fecha" dateTime={iso}>{FORMATOS[formato](fecha)}</time>;
}

/**
 * Texto de ayuda bajo un <input type="date"> nativo: el control lo dibuja el navegador
 * (con su propio formato), así que debajo mostramos la fecha ya legible.
 */
export function AyudaFecha({ prefijo, valor }: { prefijo: string; valor: string | undefined }) {
  if (!aFecha(valor)) return null;
  return <>{prefijo} <Fecha valor={valor} formato="larga" /></>;
}
