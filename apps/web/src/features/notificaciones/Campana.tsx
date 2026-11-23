import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listarNotificaciones } from './api';

/** Campana del encabezado: enlaza a /notificaciones y muestra el contador de no leídas. */
export function Campana() {
  const [noLeidas, setNoLeidas] = useState(0);

  useEffect(() => {
    let vivo = true;
    listarNotificaciones()
      .then((resultado) => { if (vivo) setNoLeidas(resultado.noLeidas); })
      .catch(() => { /* sin conexión: la campana queda sin contador */ });
    return () => { vivo = false; };
  }, []);

  return (
    <Link
      to="/notificaciones"
      className="campana"
      aria-label={`Notificaciones${noLeidas > 0 ? `, ${noLeidas} sin leer` : ''}`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2Zm6-6v-5a6 6 0 0 0-4-5.6V4a2 2 0 1 0-4 0v1.4A6 6 0 0 0 6 11v5l-2 2v1h16v-1l-2-2Z" />
      </svg>
      {noLeidas > 0 ? (
        <span className="campana__contador" aria-hidden="true">{noLeidas > 99 ? '99+' : noLeidas}</span>
      ) : null}
    </Link>
  );
}
