import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alerta, Boton } from '../../shared/ui/ui';
import { Selector } from '../../shared/ui/Selector';
import { EncabezadoOscuro, NavegacionInferior } from '../../shared/ui/graficos';
import { nombreMes } from '../../shared/format/fechas';
import { useAuth } from '../auth/AuthContext';
import {
  HistoricoMes, Proyeccion, ProyeccionMes, Recomendaciones, Severidad,
  descartarRecomendacion, obtenerProyeccion, obtenerRecomendaciones,
} from './api';
import { ConsejosAhorro } from './ConsejosAhorro';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(monto);
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

function etiquetaMes(mes: string): string {
  const [, numero] = mes.split('-').map(Number);
  return Number.isInteger(numero) ? nombreMes(numero - 1, 'short') : mes;
}

function etiquetaSeveridad(severidad: Severidad): string {
  return { INFO: 'Información', AVISO: 'Aviso', CRITICA: 'Crítica' }[severidad];
}

function LineaProyeccion({ historico, proyeccion }: {
  historico: HistoricoMes[];
  proyeccion: ProyeccionMes[];
}) {
  const puntos = [
    ...historico.map((punto) => ({ mes: punto.mes, valor: punto.gasto, tipo: 'real' as const })),
    ...proyeccion.map((punto) => ({ mes: punto.mes, valor: punto.gastoProyectado, tipo: 'proyectado' as const })),
  ];
  if (puntos.length === 0) return <p className="grafico-vacio">Aún no hay datos para graficar</p>;

  const maximo = Math.max(1, ...puntos.map((punto) => punto.valor));
  const escalaY = (valor: number) => 118 - Math.max(0, valor) / maximo * 92;
  const escalaX = (indice: number) => 28 + (puntos.length <= 1 ? 260 : indice * 260 / (puntos.length - 1));
  const reales = historico.map((punto, indice) => `${escalaX(indice)},${escalaY(punto.gasto)}`).join(' ');
  const ultimoReal = historico.at(-1);
  const inicioProyeccion = ultimoReal ? `${escalaX(historico.length - 1)},${escalaY(ultimoReal.gasto)} ` : '';
  const proyectados = proyeccion
    .map((punto, indice) => `${escalaX(historico.length + indice)},${escalaY(punto.gastoProyectado)}`)
    .join(' ');
  const resumen = puntos.map((punto) => `${punto.mes}: ${punto.valor}`).join('; ');

  return (
    <figure className="grafico-linea">
      <svg viewBox="0 0 320 150" role="img" aria-label={`Histórico y proyección de gastos. ${resumen}`}>
        {[0, 0.5, 1].map((valor) => (
          <g key={valor}>
            <line x1="28" x2="300" y1={118 - 92 * valor} y2={118 - 92 * valor} className="grafico-eje" />
            <text x="24" y={118 - 92 * valor + 3} textAnchor="end" className="grafico-eje__texto">
              {Math.round(maximo * valor)}
            </text>
          </g>
        ))}
        {reales ? <polyline points={reales} className="grafico-linea__real" /> : null}
        {proyectados ? <polyline points={`${inicioProyeccion}${proyectados}`} className="grafico-linea__plan" /> : null}
        {puntos.map((punto, indice) => (
          <g key={`${punto.mes}-${punto.tipo}`}>
            <circle cx={escalaX(indice)} cy={escalaY(punto.valor)} r="3" className="grafico-linea__punto" />
            <text x={escalaX(indice)} y="143" textAnchor="middle" className="grafico-eje__texto">{etiquetaMes(punto.mes)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="grafico-leyenda">
        <span><i className="grafico-leyenda__tinta" />Histórico</span>
        <span><i className="grafico-leyenda__linea-oro" />Proyección</span>
      </figcaption>
    </figure>
  );
}

export default function AnalisisPage() {
  const { contexto } = useAuth();
  const [parametros] = useSearchParams();
  const espacios = contexto?.espacios ?? [];
  const tienePersonalYFamiliar = espacios.some((espacio) => espacio.tipo === 'PERSONAL')
    && espacios.some((espacio) => espacio.tipo === 'FAMILIAR');
  const [espacioId, setEspacioId] = useState(
    () => espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '',
  );
  const [meses, setMeses] = useState(3);
  const [proyeccion, setProyeccion] = useState<Proyeccion | null>(null);
  const [recomendaciones, setRecomendaciones] = useState<Recomendaciones | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito' | 'info'; texto: string } | null>(null);
  const [descartandoId, setDescartandoId] = useState<string | null>(null);
  const solicitudActual = useRef(0);

  const espacio = useMemo(() => espacios.find((item) => item.id === espacioId), [espacios, espacioId]);
  const moneda = espacio?.moneda ?? 'MXN';

  useEffect(() => {
    const solicitado = parametros.get('espacioId');
    if (solicitado && espacios.some((item) => item.id === solicitado)) setEspacioId(solicitado);
  }, [parametros, espacios]);

  const cargar = useCallback(async () => {
    const actual = ++solicitudActual.current;
    if (!espacioId) {
      setProyeccion(null);
      setRecomendaciones(null);
      setCargando(false);
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const [proyeccionCargada, recomendacionesCargadas] = await Promise.all([
        obtenerProyeccion(espacioId, meses),
        obtenerRecomendaciones(espacioId),
      ]);
      if (actual !== solicitudActual.current) return;
      setProyeccion(proyeccionCargada);
      setRecomendaciones(recomendacionesCargadas);
    } catch (fallo) {
      if (actual === solicitudActual.current) {
        setError(mensajeError(fallo));
        setAviso({ tipo: 'error', texto: mensajeError(fallo) });
      }
    } finally {
      if (actual === solicitudActual.current) setCargando(false);
    }
  }, [espacioId, meses]);

  useEffect(() => { void cargar(); }, [cargar]);

  const descartar = async (id: string) => {
    if (descartandoId) return;
    setDescartandoId(id);
    setAviso(null);
    try {
      await descartarRecomendacion(id);
      setRecomendaciones((actual) => actual && actual.disponible
        ? { ...actual, recomendaciones: actual.recomendaciones.filter((recomendacion) => recomendacion.id !== id) }
        : actual);
      setAviso({ tipo: 'exito', texto: 'Recomendación descartada' });
    } catch (fallo) {
      setAviso({ tipo: 'error', texto: mensajeError(fallo) });
    } finally {
      setDescartandoId(null);
    }
  };

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Análisis" regreso="/reportes" detalle="Proyección, recomendaciones y consejos" />
      <main id="contenido-principal" className="aplicacion-movil__contenido analisis">
        <section className="panel barra-herramientas analisis__filtros" aria-label="Filtros de análisis">
          {tienePersonalYFamiliar ? (
            <Selector id="espacio" etiqueta="Espacio" value={espacioId} onChange={(evento) => setEspacioId(evento.target.value)}>
              {espacios.map((item) => (
                <option key={item.id} value={item.id}>{item.tipo === 'PERSONAL' ? 'Personal' : item.familia_nombre}</option>
              ))}
            </Selector>
          ) : null}
          <Selector id="meses" etiqueta="Meses a proyectar" value={String(meses)}
            onChange={(evento) => setMeses(Number(evento.target.value))}>
            <option value="3">3 meses</option>
            <option value="6">6 meses</option>
          </Selector>
        </section>

        {aviso ? (
          <Alerta tipo={aviso.tipo} descartable alCerrar={() => setAviso(null)}
            autoCerrarMs={aviso.tipo === 'exito' ? 5000 : undefined}>{aviso.texto}</Alerta>
        ) : null}

        <section className="panel" aria-labelledby="analisis-proyeccion">
          <h2 id="analisis-proyeccion">Proyección de gastos</h2>
          {cargando ? <p className="cargando-lista" role="status">Cargando proyección…</p>
            : error ? null
              : !proyeccion ? null
                : !proyeccion.disponible ? <p className="muted">{proyeccion.mensaje}</p>
                  : (
                    <>
                      <LineaProyeccion historico={proyeccion.historico} proyeccion={proyeccion.proyeccion} />
                      <p className="analisis__resumen">{proyeccion.resumen}</p>
                      <dl className="analisis__totales">
                        <div><dt>Promedio mensual</dt><dd>{dinero(proyeccion.promedioMensual, moneda)}</dd></div>
                        <div><dt>Meses proyectados</dt><dd>{proyeccion.proyeccion.length}</dd></div>
                      </dl>
                    </>
                  )}
        </section>

        <section className="panel" aria-labelledby="analisis-recomendaciones">
          <h2 id="analisis-recomendaciones">Recomendaciones</h2>
          {cargando ? <p className="cargando-lista" role="status">Cargando recomendaciones…</p>
            : error ? null
              : !recomendaciones ? null
                : !recomendaciones.disponible ? <p className="muted">{recomendaciones.mensaje}</p>
                  : recomendaciones.recomendaciones.length === 0
                    ? <p className="muted">No encontramos cambios relevantes en tus hábitos.</p>
                    : (
                      <ul className="lista analisis__recomendaciones" aria-label="Recomendaciones">
                        {recomendaciones.recomendaciones.map((recomendacion) => (
                          <li key={recomendacion.id}
                            className={`analisis__recomendacion analisis__recomendacion--${recomendacion.severidad.toLowerCase()}`}>
                            <div className="analisis__recomendacion-cabecera">
                              <span className={`analisis__severidad analisis__severidad--${recomendacion.severidad.toLowerCase()}`}>
                                {etiquetaSeveridad(recomendacion.severidad)}
                              </span>
                              <strong>{recomendacion.titulo}</strong>
                            </div>
                            <p>{recomendacion.mensaje}</p>
                            <div className="analisis__recomendacion-acciones">
                              <Boton variante="secundario" cargando={descartandoId === recomendacion.id}
                                disabled={descartandoId !== null && descartandoId !== recomendacion.id}
                                onClick={() => void descartar(recomendacion.id)}>Descartar</Boton>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
        </section>

        {espacioId ? <ConsejosAhorro espacioId={espacioId} moneda={moneda} /> : null}
      </main>
      <NavegacionInferior />
    </div>
  );
}
