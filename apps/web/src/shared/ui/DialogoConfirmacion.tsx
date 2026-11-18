import { ReactNode } from 'react';
import { DialogoResponsivo } from './DialogoResponsivo';
import { Boton } from './ui';

/** Confirmación accesible para acciones destructivas (reemplaza window.confirm). */
export function DialogoConfirmacion({
  abierto, titulo, children, textoConfirmar, textoCancelar = 'Volver', ocupado = false, alConfirmar, alCancelar,
}: {
  abierto: boolean;
  titulo: string;
  children: ReactNode;
  textoConfirmar: string;
  textoCancelar?: string;
  ocupado?: boolean;
  alConfirmar: () => void;
  alCancelar: () => void;
}) {
  return (
    <DialogoResponsivo abierto={abierto} alCerrar={() => { if (!ocupado) alCancelar(); }} titulo={titulo}>
      {abierto ? (
        <>
          <div className="dialogo-confirmacion__texto">{children}</div>
          <div className="dialogo-confirmacion__acciones">
            <Boton variante="secundario" disabled={ocupado} onClick={alCancelar}>{textoCancelar}</Boton>
            <Boton variante="peligro" cargando={ocupado} onClick={alConfirmar}>{textoConfirmar}</Boton>
          </div>
        </>
      ) : null}
    </DialogoResponsivo>
  );
}
