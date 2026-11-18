import { ReactNode, useEffect, useId, useRef } from 'react';
import { Boton } from './ui';

export function DialogoResponsivo({ abierto, alCerrar, titulo, children }: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const tituloId = useId();
  const focoAnterior = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialogo = ref.current;
    if (!dialogo) return;
    if (abierto) {
      if (!dialogo.open) {
        focoAnterior.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (typeof dialogo.showModal === 'function') dialogo.showModal();
        else dialogo.setAttribute('open', '');
      }
      const primerElemento = dialogo.querySelector<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      (primerElemento ?? dialogo).focus();
    } else if (dialogo.open && typeof dialogo.close === 'function') {
      dialogo.close();
    } else {
      dialogo.removeAttribute('open');
    }
    if (!abierto) focoAnterior.current?.focus();
  }, [abierto]);

  useEffect(() => {
    const dialogo = ref.current;
    if (!abierto || !dialogo || typeof dialogo.showModal === 'function') return;
    const manejarTecla = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        dialogo.removeAttribute('open');
        alCerrar();
        window.setTimeout(() => focoAnterior.current?.focus(), 0);
        return;
      }
      if (evento.key !== 'Tab') return;
      const elementos = Array.from(dialogo.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )).filter((elemento) => !elemento.hasAttribute('hidden'));
      const primero = elementos[0] ?? dialogo;
      const ultimo = elementos[elementos.length - 1] ?? dialogo;
      const focoDentro = dialogo.contains(document.activeElement);
      if (evento.shiftKey && (!focoDentro || document.activeElement === primero)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (!focoDentro || document.activeElement === ultimo)) {
        evento.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', manejarTecla);
    return () => document.removeEventListener('keydown', manejarTecla);
  }, [abierto, alCerrar]);

  const cerrar = () => {
    if (ref.current?.open && typeof ref.current.close === 'function') ref.current.close();
    else ref.current?.removeAttribute('open');
    alCerrar();
    window.setTimeout(() => focoAnterior.current?.focus(), 0);
  };

  return (
    <dialog
      ref={ref}
      className="dialogo-responsivo"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={tituloId}
      onCancel={(evento) => { evento.preventDefault(); cerrar(); }}
    >
      <div className="dialogo-responsivo__encabezado">
        <h2 id={tituloId}>{titulo}</h2>
        <div className="dialogo-responsivo__cerrar">
          <Boton type="button" variante="secundario" aria-label="Cerrar diálogo" onClick={cerrar}>Cerrar</Boton>
        </div>
      </div>
      {children}
    </dialog>
  );
}
