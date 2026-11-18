import { Boton, BotonProps } from './ui';

/**
 * Botón de "añadir" compartido (Presupuestos, Metas y Familia). Solo define el aspecto;
 * cada pantalla decide si se muestra (permisos) y lo ubica con la clase `barra-anadir`.
 */
export function BotonAnadir({ etiqueta, className, ...rest }: Omit<BotonProps, 'variante' | 'children'> & { etiqueta: string }) {
  return (
    <Boton {...rest} variante="primario" className={['boton-anadir', className].filter(Boolean).join(' ')}>
      <span className="boton-anadir__icono" aria-hidden="true">+</span>
      {etiqueta}
    </Boton>
  );
}
