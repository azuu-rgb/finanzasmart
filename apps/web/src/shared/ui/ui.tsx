import { ButtonHTMLAttributes, forwardRef, InputHTMLAttributes, ReactNode, useEffect, useId, useRef } from 'react';

export function Logo() {
  return (
    <div className="logo">
      <span className="logo__marca" aria-hidden="true">FS</span>
      <span className="logo__nombre">FinanzasSmart</span>
    </div>
  );
}

export function Tarjeta({ children, ancho = 'normal' }: { children: ReactNode; ancho?: 'normal' | 'ancho' }) {
  return (
    <main id="contenido-principal" className="pantalla">
      <section className={`tarjeta ${ancho === 'ancho' ? 'tarjeta--ancha' : ''}`}>{children}</section>
    </main>
  );
}

export function Alerta({ tipo = 'error', children, descartable = false, alCerrar, autoCerrarMs }: {
  tipo?: 'error' | 'info' | 'exito';
  children: ReactNode;
  descartable?: boolean;
  alCerrar?: () => void;
  autoCerrarMs?: number;
}) {
  const cerrarRef = useRef(alCerrar);
  useEffect(() => { cerrarRef.current = alCerrar; }, [alCerrar]);
  useEffect(() => {
    if (!autoCerrarMs) return;
    const id = window.setTimeout(() => cerrarRef.current?.(), autoCerrarMs);
    return () => window.clearTimeout(id);
  }, [autoCerrarMs]);

  return (
    <div className={`alerta alerta--${tipo}`}>
      <div className="alerta__contenido" role={tipo === 'error' ? 'alert' : 'status'}>{children}</div>
      {descartable && alCerrar ? (
        <button type="button" className="alerta__cerrar" aria-label="Cerrar aviso" onClick={alCerrar}>×</button>
      ) : null}
    </div>
  );
}

interface CampoProps extends InputHTMLAttributes<HTMLInputElement> { etiqueta: string; error?: string; ayuda?: ReactNode; derecha?: ReactNode }
export const Campo = forwardRef<HTMLInputElement, CampoProps>(function Campo({ etiqueta, error, ayuda, derecha, id, ...rest }, ref) {
  const auto = useId();
  const cid = id ?? auto;
  return (
    <div className="campo">
      <label htmlFor={cid}>{etiqueta}</label>
      <div className="campo__entrada">
        <input id={cid} ref={ref} aria-invalid={!!error} aria-describedby={error ? `${cid}-e` : ayuda ? `${cid}-a` : undefined} {...rest} />
        {derecha}
      </div>
      {error ? <p id={`${cid}-e`} className="campo__error" role="alert">{error}</p> : ayuda ? <p id={`${cid}-a`} className="campo__ayuda">{ayuda}</p> : null}
    </div>
  );
});

export type VarianteBoton = 'primario' | 'secundario' | 'peligro' | 'enlace';
export type TamanoBoton = 'normal' | 'compacto';
export interface BotonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  cargando?: boolean;
  variante?: VarianteBoton;
  tamano?: TamanoBoton;
}

/** Botón del sistema: `type="button"` por defecto, se deshabilita mientras carga y conserva clases extra. */
export const Boton = forwardRef<HTMLButtonElement, BotonProps>(function Boton({
  cargando = false, variante = 'primario', tamano = 'normal', className, type = 'button', disabled, children, ...rest
}, ref) {
  const clases = ['boton', `boton--${variante}`, tamano === 'compacto' ? 'boton--compacto' : '', cargando ? 'boton--cargando' : '', className ?? '']
    .filter(Boolean).join(' ');
  return (
    <button {...rest} ref={ref} type={type} className={clases} disabled={Boolean(disabled) || cargando} aria-busy={cargando || undefined}>
      {cargando ? <span className="spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
});
