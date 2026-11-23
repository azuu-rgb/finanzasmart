import { useCallback, useEffect, useState } from 'react';
import { Alerta, Boton } from '../../shared/ui/ui';
import { Fecha } from '../../shared/ui/Fecha';
import { EncabezadoOscuro, NavegacionInferior } from '../../shared/ui/graficos';
import { listarNotificaciones, marcarNotificacionLeida, Notificacion } from './api';

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

export default function NotificacionesPage() {
  const [items, setItems] = useState<Notificacion[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const resultado = await listarNotificaciones();
      setItems(resultado.items);
    } catch (fallo) {
      setError(mensajeError(fallo));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const marcar = async (id: string) => {
    if (ocupadoId) return;
    setOcupadoId(id);
    try {
      await marcarNotificacionLeida(id);
      setItems((actuales) => actuales.map((n) => n.id === id ? { ...n, leida: true } : n));
    } catch (fallo) {
      setError(mensajeError(fallo));
    } finally {
      setOcupadoId(null);
    }
  };

  const noLeidas = items.filter((n) => !n.leida).length;

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Notificaciones" regreso="/inicio"
        detalle={noLeidas > 0 ? `${noLeidas} sin leer` : 'Todo al día'} />
      <main id="contenido-principal" className="aplicacion-movil__contenido notificaciones">
        {error ? <Alerta descartable alCerrar={() => setError(null)}>{error}</Alerta> : null}
        {cargando ? <p className="cargando-lista" role="status">Cargando notificaciones…</p>
          : items.length === 0 ? <p className="muted">No tienes notificaciones</p>
            : (
              <ul className="lista notificaciones__lista" aria-label="Notificaciones">
                {items.map((n) => (
                  <li key={n.id} className={`notificacion${n.leida ? '' : ' notificacion--no-leida'}`}>
                    <div className="notificacion__datos">
                      <strong>{n.titulo}</strong>
                      <p>{n.mensaje}</p>
                      <span className="muted"><Fecha valor={n.creadaEn} formato="corta" /> · <Fecha valor={n.creadaEn} formato="hora" /></span>
                    </div>
                    {!n.leida ? (
                      <Boton variante="enlace" cargando={ocupadoId === n.id}
                        disabled={ocupadoId !== null && ocupadoId !== n.id}
                        onClick={() => void marcar(n.id)}>Marcar leída</Boton>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
      </main>
      <NavegacionInferior />
    </div>
  );
}
