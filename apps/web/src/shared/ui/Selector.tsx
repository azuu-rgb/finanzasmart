import { forwardRef, ReactNode, SelectHTMLAttributes, useId, useMemo } from 'react';
import { opcionesDeMes } from '../format/fechas';

export type VarianteSelector = 'claro' | 'sobre-oscuro';

export interface SelectorProps extends SelectHTMLAttributes<HTMLSelectElement> {
  etiqueta: string;
  error?: string;
  ayuda?: ReactNode;
  variante?: VarianteSelector;
  /** Clase extra del contenedor (para ubicarlo en la cuadrícula de cada pantalla). */
  claseContenedor?: string;
}

/** Select nativo estilizado: conserva el teclado y la rueda de los móviles y la accesibilidad del control. */
export const Selector = forwardRef<HTMLSelectElement, SelectorProps>(function Selector({
  etiqueta, error, ayuda, variante = 'claro', claseContenedor, className, id, children, ...rest
}, ref) {
  const automatico = useId();
  const sid = id ?? automatico;
  const descrito = error ? `${sid}-e` : ayuda ? `${sid}-a` : undefined;
  return (
    <div className={['campo', 'selector', `selector--${variante}`, claseContenedor].filter(Boolean).join(' ')}>
      <label htmlFor={sid}>{etiqueta}</label>
      <select
        {...rest}
        ref={ref}
        id={sid}
        className={['selector__control', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={descrito}
      >
        {children}
      </select>
      {error ? <p id={`${sid}-e`} className="campo__error" role="alert">{error}</p>
        : ayuda ? <p id={`${sid}-a`} className="campo__ayuda">{ayuda}</p> : null}
    </div>
  );
});

/** Selector de mes: muestra "Noviembre 2026" y entrega el valor ISO "2026-11". */
export function SelectorMes({ valor, alCambiar, etiqueta = 'Mes', ...rest }: Omit<SelectorProps, 'value' | 'onChange' | 'etiqueta'> & {
  valor: string;
  alCambiar: (mes: string) => void;
  etiqueta?: string;
}) {
  const opciones = useMemo(() => opcionesDeMes({ incluir: valor }), [valor]);
  return (
    <Selector {...rest} etiqueta={etiqueta} className="fecha" value={valor}
      onChange={(evento) => { if (evento.target.value) alCambiar(evento.target.value); }}>
      {opciones.map((opcion) => <option key={opcion.valor} value={opcion.valor}>{opcion.texto}</option>)}
    </Selector>
  );
}
