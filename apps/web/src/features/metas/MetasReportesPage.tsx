import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alerta, Boton } from '../../shared/ui/ui';
import { Anillo, EncabezadoOscuro, LineaAcumulada, NavegacionInferior } from '../../shared/ui/graficos';
import { useAuth } from '../auth/AuthContext';
import { listarMetas, listarReportesMetas, Meta, ReporteMeta } from './api';

type EstadoFiltro = 'ACTIVAS' | 'LOGRADAS' | 'TODAS';
type Orden = 'asc' | 'desc';

function dinero(cantidad: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(cantidad);
}

function fechaLegible(fecha: string | null) {
  if (!fecha) return 'Sin fecha límite';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${fecha.slice(0, 10)}T12:00:00Z`));
}

function fechaEvento(fecha: string) {
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(`${fecha.slice(0, 10)}T12:00:00Z`));
}

function obtenerEstado(reporte: ReporteMeta, hoy = new Date()): { texto: string; icono: string } {
  const { meta } = reporte;
  if (meta.estado === 'LOGRADA') return { texto: 'Lograda', icono: '✓' };
  if (meta.fechaLimite && new Date(`${meta.fechaLimite}T23:59:59Z`) < hoy && meta.restante > 0) {
    return { texto: 'Atrasada', icono: '!' };
  }
  if (meta.porcentaje >= 80) return { texto: 'Casi lista', icono: '◉' };
  return { texto: 'Al día', icono: '✓' };
}

function planLineal(reporte: ReporteMeta) {
  const { creadaEn } = reporte.meta;
  const { fechaLimite, montoObjetivo } = reporte.meta;
  if (!fechaLimite) return [];
  return [
    { fecha: creadaEn.slice(0, 10), acumulado: 0 },
    { fecha: fechaLimite, acumulado: montoObjetivo },
  ];
}

function nombreCampo(campo: string) {
  const nombres: Record<string, string> = {
    monto_objetivo: 'monto objetivo',
    fecha_limite: 'fecha límite',
    estado: 'estado',
    nombre: 'nombre',
    descripcion: 'descripción',
  };
  return nombres[campo] ?? campo;
}

function csvCelda(valor: string | number) {
  return `"${String(valor).replaceAll('"', '""')}"`;
}

export function crearCSV(reportes: ReporteMeta[]) {
  const filas = [
    ['Meta', 'Fecha ISO', 'Evento', 'Monto', 'Integrante', 'Acumulado después del aporte'],
    ...reportes.flatMap(({ meta, eventos }) => eventos.map((evento) => [
      meta.nombre,
      evento.fecha,
      evento.tipo,
      evento.monto ?? '',
      evento.integrante ?? 'No disponible',
      evento.acumuladoDespues ?? '',
    ])),
  ];
  return `\uFEFF${filas.map((fila) => fila.map(csvCelda).join(',')).join('\r\n')}`;
}

function descargarCSV(reportes: ReporteMeta[]) {
  const blob = new Blob([crearCSV(reportes)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = 'reporte-metas.csv';
  enlace.hidden = true;
  // Firefox necesita el enlace en el documento, y Safari cancela la descarga si la URL se revoca de inmediato.
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function MetasReportesPage() {
  const { contexto } = useAuth();
  const [parametros] = useSearchParams();
  const espacios = contexto?.espacios ?? [];
  const [espacioId, setEspacioId] = useState(
    () => parametros.get('espacioId') ?? espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '',
  );
  const [metas, setMetas] = useState<Meta[]>([]);
  const [metaId, setMetaId] = useState(parametros.get('meta') ?? '');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [estado, setEstado] = useState<EstadoFiltro>('TODAS');
  const [limitesVisibles, setLimitesVisibles] = useState<Record<string, number>>({});
  const [reportes, setReportes] = useState<ReporteMeta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reintento, setReintento] = useState(0);
  const [orden, setOrden] = useState<Orden>('desc');
  const solicitudActual = useRef(0);
  const limiteConsulta = Math.max(20, ...Object.values(limitesVisibles));

  useEffect(() => {
    const espacioInicial = parametros.get('espacioId');
    if (espacioInicial && espacios.some((espacio) => espacio.id === espacioInicial)) setEspacioId(espacioInicial);
    setMetaId(parametros.get('meta') ?? '');
  }, [parametros, espacios]);

  useEffect(() => {
    if (!espacioId) {
      setMetas([]);
      return;
    }
    let vigente = true;
    void listarMetas(espacioId).then((lista) => {
      if (vigente) setMetas(lista);
    }).catch(() => {
      if (vigente) setMetas([]);
    });
    return () => { vigente = false; };
  }, [espacioId]);

  const cargar = useCallback(async () => {
    const solicitud = ++solicitudActual.current;
    if (!espacioId) {
      setReportes([]);
      setCargando(false);
      setError(null);
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const datos = await listarReportesMetas({
        espacioId, metaId: metaId || undefined, desde: desde || undefined, hasta: hasta || undefined,
        estado, limite: limiteConsulta,
      });
      if (solicitud === solicitudActual.current) setReportes(datos);
    } catch (fallo) {
      if (solicitud === solicitudActual.current) {
        setError(fallo instanceof Error ? fallo.message : 'No se pudo cargar el reporte');
      }
    } finally {
      if (solicitud === solicitudActual.current) setCargando(false);
    }
  }, [espacioId, metaId, desde, hasta, estado, limiteConsulta]);

  useEffect(() => { void cargar(); }, [cargar, reintento]);

  const moneda = espacios.find((espacio) => espacio.id === espacioId)?.moneda ?? reportes[0]?.meta.monedaCodigo ?? 'MXN';
  const reportesOrdenados = useMemo(() => reportes.map((reporte) => ({
    ...reporte,
    eventos: [...reporte.eventos].sort((a, b) => orden === 'desc'
      ? b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id)
      : a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id)),
  })), [reportes, orden]);

  const cambiarEspacio = (nuevoEspacio: string) => {
    setEspacioId(nuevoEspacio);
    setMetaId('');
    setLimitesVisibles({});
  };

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Reportes de metas" detalle="Aportes y cambios registrados">
        <Link className="metas-reportes__regreso" to={`/metas?espacioId=${encodeURIComponent(espacioId)}`}>
          ← Regresar a Metas
        </Link>
      </EncabezadoOscuro>
      <main id="contenido-principal" className="aplicacion-movil__contenido metas-reportes">
        <section className="panel metas-reportes__filtros" aria-label="Filtros del reporte">
          {espacios.length > 1 ? <div className="campo">
            <label htmlFor="reporte-espacio">Espacio</label>
            <select id="reporte-espacio" value={espacioId} onChange={(evento) => cambiarEspacio(evento.target.value)}>
              {espacios.map((espacio) => <option key={espacio.id} value={espacio.id}>
                {espacio.tipo === 'PERSONAL' ? 'Personal' : espacio.familia_nombre}
              </option>)}
            </select>
          </div> : null}
          <div className="campo">
            <label htmlFor="reporte-meta">Meta</label>
            <select id="reporte-meta" value={metaId} onChange={(evento) => { setMetaId(evento.target.value); setLimitesVisibles({}); }}>
              <option value="">Todas las metas</option>
              {metas.map((meta) => <option key={meta.id} value={meta.id}>{meta.nombre}</option>)}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="reporte-desde">Desde</label>
            <input id="reporte-desde" type="date" value={desde} onChange={(evento) => {
              setDesde(evento.target.value);
              setLimitesVisibles({});
            }} />
          </div>
          <div className="campo">
            <label htmlFor="reporte-hasta">Hasta</label>
            <input id="reporte-hasta" type="date" value={hasta} onChange={(evento) => {
              setHasta(evento.target.value);
              setLimitesVisibles({});
            }} />
          </div>
          <div className="campo">
            <label htmlFor="reporte-estado">Estado</label>
            <select id="reporte-estado" value={estado} onChange={(evento) => { setEstado(evento.target.value as EstadoFiltro); setLimitesVisibles({}); }}>
              <option value="ACTIVAS">Activas</option>
              <option value="LOGRADAS">Logradas</option>
              <option value="TODAS">Todas</option>
            </select>
          </div>
          <Boton variante="secundario" className="metas-reportes__exportar" onClick={() => descargarCSV(reportesOrdenados.map((reporte) => ({
            ...reporte,
            eventos: reporte.eventos.slice(0, limitesVisibles[reporte.meta.id] ?? 20),
          })))}
            disabled={cargando || reportesOrdenados.every((reporte) => reporte.eventos.length === 0)}>
            Exportar CSV
          </Boton>
        </section>

        {cargando ? <div className="metas-reportes__esqueletos" role="status" aria-label="Cargando reportes">
          <span /><span /><span />
        </div> : error ? <Alerta tipo="error">
          <span>{error}</span>
          <Boton variante="secundario" tamano="compacto" className="metas-reportes__reintentar" onClick={() => setReintento((actual) => actual + 1)}>Reintentar</Boton>
        </Alerta> : reportesOrdenados.length === 0 ? <p className="panel metas-reportes__vacio">No hay metas que coincidan con los filtros.</p> : (
          <>
            <nav className="panel metas-reportes__indice" aria-label="Índice de metas">
              <h2>Ir a una meta</h2>
              <ul>{reportesOrdenados.map(({ meta }) => <li key={meta.id}>
                <a href={`#reporte-${meta.id}`}>Ir a {meta.nombre}</a>
              </li>)}</ul>
            </nav>
            {reportesOrdenados.map((reporte) => {
              const { meta, resumen, eventos, eventosTotal, serieAportes } = reporte;
              const eventosVisibles = eventos.slice(0, limitesVisibles[meta.id] ?? 20);
              const estadoMeta = obtenerEstado(reporte);
              const meses = meta.fechaLimite
                ? Math.max(1, (new Date(`${meta.fechaLimite}T12:00:00Z`).getFullYear() - new Date().getFullYear()) * 12
                  + new Date(`${meta.fechaLimite}T12:00:00Z`).getMonth() - new Date().getMonth())
                : 0;
              const ritmo = meses && meta.restante > 0 ? meta.restante / meses : 0;
              return (
                <section className="panel metas-reportes__meta" id={`reporte-${meta.id}`} key={meta.id} tabIndex={-1} aria-labelledby={`titulo-${meta.id}`}>
                  <header className="metas-reportes__cabecera">
                    <div className="metas-reportes__titulo">
                      <h2 id={`titulo-${meta.id}`} tabIndex={-1}>{meta.nombre}</h2>
                      <p className="metas-reportes__estado"><span aria-hidden="true">{estadoMeta.icono}</span> {estadoMeta.texto}</p>
                      <p>{dinero(meta.aportado, moneda)} de {dinero(meta.montoObjetivo, moneda)}</p>
                      <p>Fecha límite: {fechaLegible(meta.fechaLimite)}</p>
                    </div>
                    <Anillo porcentaje={meta.porcentaje} etiqueta={`Progreso de ${meta.nombre}`} />
                  </header>
                  <dl className="metas-reportes__resumen">
                    <div><dt>Total aportado</dt><dd>{dinero(resumen.totalAportado, moneda)}</dd></div>
                    <div><dt>Aportes realizados</dt><dd>{resumen.aportesRealizados}</dd></div>
                    <div><dt>Promedio por aporte</dt><dd>{resumen.promedioPorAporte === null ? 'No disponible' : dinero(resumen.promedioPorAporte, moneda)}</dd></div>
                    <div><dt>Último aporte</dt><dd>{resumen.ultimoAporte ? fechaLegible(resumen.ultimoAporte) : 'No disponible'}</dd></div>
                    <div><dt>Lo que falta</dt><dd>{dinero(meta.restante, moneda)}</dd></div>
                    {meta.fechaLimite ? <div><dt>Ritmo sugerido por mes</dt><dd>{dinero(ritmo, moneda)}</dd></div> : null}
                  </dl>
                  <div className="metas-reportes__grafico">
                    <h3>Aportes acumulados y plan</h3>
                    <LineaAcumulada aportes={serieAportes} plan={planLineal(reporte)} objetivo={meta.montoObjetivo} />
                  </div>
                  {resumen.aportesRealizados === 0 ? <p className="metas-reportes__sin-aportes">Esta meta aún no tiene aportes</p> : null}
                  <div className="metas-reportes__eventos">
                    <h3>Historial de eventos</h3>
                    <div className="metas-reportes__tabla-contenedor">
                      <table>
                        <caption>Eventos de {meta.nombre}, ordenados por fecha</caption>
                        <thead><tr>
                          <th scope="col" aria-sort={orden === 'desc' ? 'descending' : 'ascending'}><button type="button" className="metas-reportes__ordenar" onClick={() => setOrden((actual) => actual === 'desc' ? 'asc' : 'desc')}>
                            Fecha <span aria-hidden="true">{orden === 'desc' ? '↓' : '↑'}</span>
                          </button></th>
                          <th scope="col">Evento</th><th scope="col">Monto</th>
                          <th scope="col">Integrante</th><th scope="col">Acumulado</th>
                        </tr></thead>
                        <tbody>{eventosVisibles.map((evento) => <tr key={evento.id}>
                          <td>{fechaEvento(evento.fecha)}</td>
                          <td>{evento.tipo === 'APORTE' ? 'Aporte' : evento.tipo === 'CREADA' ? 'Meta creada' : evento.tipo === 'LOGRADA' ? 'Meta lograda' : `Meta actualizada${evento.cambios.length ? ` · ${evento.cambios.map(nombreCampo).join(', ')}` : ''}`}</td>
                          <td>{evento.monto === null ? '—' : dinero(evento.monto, moneda)}</td>
                          <td>{evento.integrante || 'No disponible'}</td>
                          <td>{evento.acumuladoDespues === null ? '—' : dinero(evento.acumuladoDespues, moneda)}</td>
                        </tr>)}</tbody>
                      </table>
                      <ul className="metas-reportes__tarjetas-evento" aria-label={`Eventos de ${meta.nombre}`}>
                        {eventosVisibles.map((evento) => <li key={evento.id}>
                          <strong>{evento.tipo === 'APORTE' ? 'Aporte' : evento.tipo === 'CREADA' ? 'Meta creada' : evento.tipo === 'LOGRADA' ? 'Meta lograda' : 'Meta actualizada'}</strong>
                          <time dateTime={evento.fecha}>{fechaEvento(evento.fecha)}</time>
                          {evento.monto !== null ? <span>{dinero(evento.monto, moneda)}</span> : null}
                          <span>{evento.integrante || 'No disponible'}</span>
                          {evento.acumuladoDespues !== null ? <span>Acumulado: {dinero(evento.acumuladoDespues, moneda)}</span> : null}
                          {evento.cambios.length > 0 ? <span>Cambios: {evento.cambios.map(nombreCampo).join(', ')}</span> : null}
                        </li>)}
                      </ul>
                    </div>
                    {eventosVisibles.length === 0 ? <p className="muted">No hay eventos en este rango de fechas.</p> : null}
                    {eventosVisibles.length < eventosTotal && (limitesVisibles[meta.id] ?? 20) < 200 ? <Boton variante="secundario" className="metas-reportes__mas"
                      onClick={() => setLimitesVisibles((actual) => ({
                        ...actual,
                        [meta.id]: Math.min((actual[meta.id] ?? 20) + 20, 200),
                      }))}>Ver más eventos</Boton> : null}
                    {eventosTotal > 200 && (limitesVisibles[meta.id] ?? 20) >= 200
                      ? <p className="muted">Se muestran los primeros 200 eventos de esta meta.</p> : null}
                  </div>
                </section>
              );
            })}
          </>
        )}
      </main>
      <NavegacionInferior />
    </div>
  );
}
