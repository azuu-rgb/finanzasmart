import { forwardRef, ReactNode, SelectHTMLAttributes, useId } from 'react';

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
