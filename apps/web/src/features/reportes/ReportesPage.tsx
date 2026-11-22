import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alerta, Boton } from '../../shared/ui/ui';
import { Selector } from '../../shared/ui/Selector';
import { SelectorMes } from '../../shared/ui/SelectorMes';
import { BarraProgreso, COLORES_GRAFICOS, Dona, EncabezadoOscuro, NavegacionInferior } from '../../shared/ui/graficos';
import { formatearMes, mesISO } from '../../shared/format/fechas';
import { useAuth } from '../auth/AuthContext';
import {
  ReporteCategorias, TipoReporte, exportarReporte, obtenerReporteCategorias,
} from './api';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(monto);
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

function finDeMes(periodo: string): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const ultimo = new Date(anio, mes, 0).getDate();
  return `${periodo}-${String(ultimo).padStart(2, '0')}`;
}

export default function ReportesPage() {
  const { contexto } = useAuth();
  const [parametros] = useSearchParams();
  const espacios = contexto?.espacios ?? [];
  const tienePersonalYFamiliar = espacios.some((espacio) => espacio.tipo === 'PERSONAL')
    && espacios.some((espacio) => espacio.tipo === 'FAMILIAR');
  const [espacioId, setEspacioId] = useState(
    () => espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '',
  );
  const [periodo, setPeriodo] = useState(() => mesISO());
  const [tipo, setTipo] = useState<TipoReporte>('GASTO');
  const [reporte, setReporte] = useState<ReporteCategorias | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito' | 'info'; texto: string } | null>(null);
  const [exportando, setExportando] = useState(false);
  const solicitudActual = useRef(0);

  const espacio = useMemo(() => espacios.find((item) => item.id === espacioId), [espacios, espacioId]);
  const moneda = espacio?.moneda ?? 'MXN';
  const desde = `${periodo}-01`;
  const hasta = finDeMes(periodo);

  useEffect(() => {
    const solicitado = parametros.get('espacioId');
    if (solicitado && espacios.some((item) => item.id === solicitado)) setEspacioId(solicitado);
  }, [parametros, espacios]);

  const cargar = useCallback(async () => {
    const actual = ++solicitudActual.current;
    if (!espacioId) {
      setReporte(null);
      setCargando(false);
      return;
    }
    setCargando(true);
    setErrorCarga(null);
    try {
      const resultado = await obtenerReporteCategorias({ espacioId, desde, hasta, tipo });
      if (actual !== solicitudActual.current) return;
      setReporte(resultado);
    } catch (error) {
      if (actual === solicitudActual.current) {
        setErrorCarga(mensajeError(error));
        setAviso({ tipo: 'error', texto: mensajeError(error) });
      }
    } finally {
      if (actual === solicitudActual.current) setCargando(false);
    }
  }, [espacioId, desde, hasta, tipo]);

  useEffect(() => { void cargar(); }, [cargar]);

  const exportar = async () => {
    if (!reporte || reporte.total === 0 || exportando) return;
    setExportando(true);
    setAviso(null);
    try {
      const archivo = await exportarReporte({ espacioId, desde, hasta, tipo });
      const blob = new Blob([archivo.contenido], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = archivo.nombreArchivo;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(url);
      setAviso({ tipo: 'exito', texto: 'Reporte exportado' });
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro
        titulo="Reportes"
        regreso="/movimientos"
        detalle={`${tipo === 'GASTO' ? 'Gastos' : 'Ingresos'} · ${formatearMes(periodo)}`}
      />
      <main id="contenido-principal" className="aplicacion-movil__contenido reportes">
        <section className="panel barra-herramientas reportes__filtros" aria-label="Filtros del reporte">
          {tienePersonalYFamiliar ? (
            <Selector id="espacio" etiqueta="Espacio" value={espacioId} onChange={(evento) => setEspacioId(evento.target.value)}>
              {espacios.map((item) => (
                <option key={item.id} value={item.id}>{item.tipo === 'PERSONAL' ? 'Personal' : item.familia_nombre}</option>
              ))}
            </Selector>
          ) : null}
          <SelectorMes id="periodo" valor={periodo} alCambiar={setPeriodo} />
          <Selector id="tipo" etiqueta="Tipo" value={tipo} onChange={(evento) => setTipo(evento.target.value as TipoReporte)}>
            <option value="GASTO">Gastos</option>
            <option value="INGRESO">Ingresos</option>
          </Selector>
          <div className="barra-anadir">
            <Link className="boton boton--secundario" to={`/analisis?${new URLSearchParams({ espacioId })}`}>Análisis</Link>
            <Boton variante="secundario" cargando={exportando} disabled={!reporte || reporte.total === 0}
              onClick={() => void exportar()}>Exportar CSV</Boton>
          </div>
        </section>

        {aviso ? (
          <Alerta tipo={aviso.tipo} descartable alCerrar={() => setAviso(null)}
            autoCerrarMs={aviso.tipo === 'exito' ? 5000 : undefined}>{aviso.texto}</Alerta>
        ) : null}

        {cargando ? <p className="cargando-lista" role="status">Cargando reporte…</p>
          : errorCarga ? null
            : !reporte || reporte.total === 0 ? (
              <section className="panel" aria-labelledby="reporte-vacio">
                <h2 id="reporte-vacio">Por categoría</h2>
                <p className="muted">Sin datos en el periodo</p>
              </section>
            ) : (
              <>
                <section className="panel" aria-labelledby="reporte-resumen">
                  <h2 id="reporte-resumen">Por categoría</h2>
                  <div className="reportes__resumen">
                    <Dona
                      segmentos={reporte.categorias.map((categoria) => ({ nombre: categoria.categoriaNombre, valor: categoria.total }))}
                      porcentaje={reporte.categorias[0]?.porcentaje ?? 0}
                      etiqueta={reporte.categorias[0]?.categoriaNombre ?? 'sin datos'}
                    />
                    <dl className="reportes__totales">
                      <div><dt>{tipo === 'GASTO' ? 'Gasto total' : 'Ingreso total'}</dt><dd>{dinero(reporte.total, moneda)}</dd></div>
                      <div><dt>Categorías</dt><dd>{reporte.categorias.length}</dd></div>
                      <div><dt>Mayor categoría</dt><dd>{reporte.categorias[0]?.categoriaNombre}</dd></div>
                    </dl>
                  </div>
                  <p className="muted">El centro muestra el porcentaje de la mayor categoría.</p>
                </section>

                <section className="panel" aria-labelledby="reporte-distribucion">
                  <h2 id="reporte-distribucion">Distribución</h2>
                  <ul className="lista reportes__categorias" aria-label="Distribución por categoría">
                    {reporte.categorias.map((categoria, indice) => (
                      <li key={categoria.categoriaId ?? categoria.categoriaNombre} className="reporte-categoria">
                        <div className="reporte-categoria__fila">
                          <strong className="reporte-categoria__nombre">
                            <span className="reporte-categoria__color" aria-hidden="true"
                              style={{ background: COLORES_GRAFICOS[indice % COLORES_GRAFICOS.length] }} />
                            {categoria.categoriaNombre}
                          </strong>
                          <span>{dinero(categoria.total, moneda)} · {categoria.porcentaje}%</span>
                        </div>
                        <BarraProgreso porcentaje={categoria.porcentaje} etiqueta={`${categoria.categoriaNombre}: ${categoria.porcentaje}%`} />
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}
      </main>
      <NavegacionInferior />
    </div>
  );
}
