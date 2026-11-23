import { useCallback, useEffect, useRef, useState } from 'react';
import { Boton } from '../../shared/ui/ui';
import { Consejos, obtenerConsejos } from './api';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(monto);
}

/**
 * Consejos para ahorrar. Se carga aparte del resto de Análisis porque generar con IA
 * puede tardar varios segundos la primera vez del día.
 */
export function ConsejosAhorro({ espacioId, moneda }: { espacioId: string; moneda: string }) {
  const [datos, setDatos] = useState<Consejos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const solicitudActual = useRef(0);

  const cargar = useCallback(async () => {
    const actual = ++solicitudActual.current;
    setCargando(true);
    setError(null);
    try {
      const respuesta = await obtenerConsejos(espacioId);
      if (actual === solicitudActual.current) setDatos(respuesta);
    } catch (fallo) {
      if (actual === solicitudActual.current) {
        setDatos(null);
        setError(fallo instanceof Error ? fallo.message : 'No pudimos cargar los consejos');
      }
    } finally {
      if (actual === solicitudActual.current) setCargando(false);
    }
  }, [espacioId]);

  useEffect(() => { if (espacioId) void cargar(); }, [cargar, espacioId]);

  return (
    <section className="panel" aria-labelledby="analisis-consejos" aria-busy={cargando}>
      <div className="analisis__consejos-cabecera">
        <h2 id="analisis-consejos">Consejos para ahorrar</h2>
        {!cargando && datos?.disponible ? (
          <span className={`analisis__origen analisis__origen--${datos.origen.toLowerCase()}`}>
            {datos.origen === 'IA' ? 'Generado con IA' : 'Consejos básicos'}
          </span>
        ) : null}
      </div>

      {cargando ? <p className="cargando-lista" role="status">Preparando tus consejos…</p>
        : error ? (
          <div className="analisis__consejos-error">
            <p role="alert">{error}</p>
            <Boton variante="secundario" onClick={() => void cargar()}>Reintentar</Boton>
          </div>
        )
          : !datos ? null
            : !datos.disponible ? <p className="muted">{datos.mensaje}</p>
              : (
                <>
                  {datos.aviso ? <p className="analisis__consejos-aviso" role="status">{datos.aviso}</p> : null}
                  {datos.consejos.length === 0
                    ? <p className="muted">Por ahora no tenemos consejos nuevos para ti.</p>
                    : (
                      <ul className="lista analisis__consejos" aria-label="Consejos para ahorrar">
                        {datos.consejos.map((consejo, indice) => (
                          <li key={`${indice}-${consejo.titulo}`} className="analisis__consejo">
                            <strong>{consejo.titulo}</strong>
                            <p>{consejo.mensaje}</p>
                            {consejo.ahorroMensualEstimado !== null || consejo.categoria ? (
                              <p className="analisis__consejo-detalle">
                                {consejo.ahorroMensualEstimado !== null
                                  ? <span>Ahorro estimado: <b>{dinero(consejo.ahorroMensualEstimado, moneda)} al mes</b></span>
                                  : null}
                                {consejo.categoria ? <span>Categoría: {consejo.categoria}</span> : null}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  <p className="analisis__consejos-nota">
                    {datos.origen === 'IA'
                      ? 'Generados con IA a partir de tus totales; pueden contener errores. No son asesoría financiera profesional.'
                      : 'Calculados con tus totales. No son asesoría financiera profesional.'}
                  </p>
                </>
              )}
    </section>
  );
}
