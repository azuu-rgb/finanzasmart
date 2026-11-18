import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alerta, Boton } from '../../shared/ui/ui';
import { Selector } from '../../shared/ui/Selector';
import { Fecha } from '../../shared/ui/Fecha';
import { EncabezadoOscuro, EtiquetaEstadoMeta, NavegacionInferior } from '../../shared/ui/graficos';
import { useAuth } from '../auth/AuthContext';
import { EventoReporteMeta, listarReportesMetas, ReporteMeta } from './api';

/** Máximo que acepta la API por meta. */
const LIMITE_EVENTOS = 200;

type Mostrar = 'TODOS' | 'APORTES';

function dinero(cantidad: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(cantidad);
}

const NOMBRE_CAMPO: Record<string, string> = {
  monto_objetivo: 'monto objetivo', fecha_limite: 'fecha límite', estado: 'estado', nombre: 'nombre', descripcion: 'descripción',
};

function tituloEvento(evento: EventoReporteMeta) {
  if (evento.tipo === 'APORTE') return 'Aporte';
  if (evento.tipo === 'CREADA') return 'Meta creada';
  if (evento.tipo === 'LOGRADA') return 'Meta lograda';
  return 'Meta actualizada';
}

const ICONO_EVENTO: Record<EventoReporteMeta['tipo'], string> = { APORTE: '+', CREADA: '★', ACTUALIZADA: '✎', LOGRADA: '✓' };

/** Pantalla con el historial (aportes y cambios) de todas las metas, agrupado por meta. */
export default function MetasAportesPage() {
  const { contexto } = useAuth();
  const [parametros] = useSearchParams();
  const espacios = contexto?.espacios ?? [];
  const [espacioId, setEspacioId] = useState(() => {
    const solicitado = parametros.get('espacioId');
    if (solicitado && espacios.some((espacio) => espacio.id === solicitado)) return solicitado;
    return espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '';
  });
  const [mostrar, setMostrar] = useState<Mostrar>('TODOS');
  const [reportes, setReportes] = useState<ReporteMeta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const solicitudActual = useRef(0);
  const moneda = espacios.find((espacio) => espacio.id === espacioId)?.moneda ?? 'MXN';

  const cargar = useCallback(async () => {
    const solicitud = ++solicitudActual.current;
    if (!espacioId) {
      setReportes([]);
      setCargando(false);
      return;
    }
    setCargando(true);
    setError(null);
    try {
      const datos = await listarReportesMetas({ espacioId, estado: 'TODAS', limite: LIMITE_EVENTOS });
      if (solicitud === solicitudActual.current) setReportes(datos);
    } catch (fallo) {
      if (solicitud === solicitudActual.current) setError(fallo instanceof Error ? fallo.message : 'No pudimos cargar los aportes');
    } finally {
      if (solicitud === solicitudActual.current) setCargando(false);
    }
  }, [espacioId]);

  useEffect(() => { void cargar(); }, [cargar]);

  const grupos = useMemo(() => reportes.map((reporte) => ({
    ...reporte,
    eventos: reporte.eventos
      .filter((evento) => mostrar === 'TODOS' || evento.tipo === 'APORTE')
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id)),
  })), [reportes, mostrar]);

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Aportes" detalle="Historial de movimientos de tus metas"
        regreso={`/metas${espacioId ? `?espacioId=${encodeURIComponent(espacioId)}` : ''}`} />
      <main id="contenido-principal" className="aplicacion-movil__contenido metas-aportes">
        <section className="panel barra-herramientas" aria-label="Filtros de aportes">
          {espacios.length > 1 ? (
            <Selector id="aportes-espacio" etiqueta="Espacio" value={espacioId} onChange={(evento) => setEspacioId(evento.target.value)}>
              {espacios.map((espacio) => <option key={espacio.id} value={espacio.id}>
                {espacio.tipo === 'PERSONAL' ? 'Personal' : espacio.familia_nombre}
              </option>)}
            </Selector>
          ) : null}
          <Selector id="aportes-mostrar" etiqueta="Mostrar" value={mostrar} onChange={(evento) => setMostrar(evento.target.value as Mostrar)}>
            <option value="TODOS">Todos los movimientos</option>
            <option value="APORTES">Solo aportes</option>
          </Selector>
        </section>

        {cargando ? <p className="cargando-lista" role="status">Cargando aportes…</p>
          : error ? (
            <Alerta>
              {error}
              <Boton variante="secundario" tamano="compacto" className="metas-aportes__reintentar" onClick={() => void cargar()}>Reintentar</Boton>
            </Alerta>
          ) : grupos.length === 0 ? <p className="panel muted">Aún no tienes metas en este espacio.</p>
            : grupos.map(({ meta, resumen, eventos, eventosTotal }) => (
              <section key={meta.id} className="panel metas-aportes__grupo" aria-labelledby={`aportes-${meta.id}`}>
                <header className="metas-aportes__cabecera">
                  <h2 id={`aportes-${meta.id}`}>{meta.nombre}</h2>
                  <EtiquetaEstadoMeta estado={meta.estado} />
                </header>
                <p className="metas-aportes__resumen">
                  {resumen.aportesRealizados} {resumen.aportesRealizados === 1 ? 'aporte' : 'aportes'} · {dinero(resumen.totalAportado, meta.monedaCodigo || moneda)} de {dinero(meta.montoObjetivo, meta.monedaCodigo || moneda)}
                </p>
                {eventos.length === 0 ? <p className="muted">{mostrar === 'APORTES' ? 'Aún no hay aportes' : 'Sin movimientos'}</p> : (
                  <ol className="metas-aportes__lista" aria-label={`Movimientos de ${meta.nombre}`}>
                    {eventos.map((evento) => (
                      <li key={evento.id} className={`metas-aportes__evento metas-aportes__evento--${evento.tipo.toLowerCase()}`}>
                        <span className="metas-aportes__icono" aria-hidden="true">{ICONO_EVENTO[evento.tipo]}</span>
                        <div className="metas-aportes__detalle">
                          <strong>{tituloEvento(evento)}</strong>
                          <Fecha valor={evento.fecha} />
                          {evento.integrante ? <span className="muted">{evento.integrante}</span> : null}
                          {evento.cambios.length > 0
                            ? <span className="muted">Cambió: {evento.cambios.map((campo) => NOMBRE_CAMPO[campo] ?? campo).join(', ')}</span> : null}
                        </div>
                        <div className="metas-aportes__montos">
                          {evento.monto !== null ? <strong>+{dinero(evento.monto, meta.monedaCodigo || moneda)}</strong> : null}
                          {evento.acumuladoDespues !== null
                            ? <span className="muted">Acumulado: {dinero(evento.acumuladoDespues, meta.monedaCodigo || moneda)}</span> : null}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {eventosTotal > LIMITE_EVENTOS ? <p className="muted">Se muestran {LIMITE_EVENTOS} de {eventosTotal} movimientos.</p> : null}
              </section>
            ))}
      </main>
      <NavegacionInferior />
    </div>
  );
}
