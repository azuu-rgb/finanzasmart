import { useEffect, useState } from 'react';
import { Alerta } from '../../shared/ui/ui';
import { BarrasMensuales, Dona } from '../../shared/ui/graficos';
import { mesISO } from '../../shared/format/fechas';
import { CategoriaReporte, obtenerReporteCategorias } from '../reportes/api';
import { obtenerResumenMensual, ResumenMes } from '../reportes/resumenMensual';

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

function finDeMes(periodo: string): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const ultimo = new Date(anio, mes, 0).getDate();
  return `${periodo}-${String(ultimo).padStart(2, '0')}`;
}

/** Gráficas del espacio familiar: flujo mensual y distribución de gastos e ingresos por categoría. */
export function GraficasFamilia({ espacioId }: { espacioId: string }) {
  const [serie, setSerie] = useState<ResumenMes[]>([]);
  const [gastos, setGastos] = useState<CategoriaReporte[]>([]);
  const [ingresos, setIngresos] = useState<CategoriaReporte[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError(null);
    const periodo = mesISO();
    const desde = `${periodo}-01`;
    const hasta = finDeMes(periodo);
    Promise.all([
      obtenerResumenMensual(espacioId, periodo),
      obtenerReporteCategorias({ espacioId, desde, hasta, tipo: 'GASTO' }),
      obtenerReporteCategorias({ espacioId, desde, hasta, tipo: 'INGRESO' }),
    ])
      .then(([serieMensual, reporteGastos, reporteIngresos]) => {
        if (!vigente) return;
        setSerie(serieMensual);
        setGastos(reporteGastos.categorias);
        setIngresos(reporteIngresos.categorias);
      })
      .catch((fallo: unknown) => { if (vigente) setError(mensajeError(fallo)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [espacioId]);

  if (cargando) return <p className="cargando-lista" role="status">Cargando gráficas…</p>;
  if (error) return <Alerta descartable alCerrar={() => setError(null)}>{error}</Alerta>;

  const hayMovimientos = serie.some((mes) => mes.ingresos > 0 || mes.gastos > 0);

  return (
    <>
      <section className="panel" aria-labelledby="familia-flujo">
        <h2 id="familia-flujo">Ingresos y gastos</h2>
        {hayMovimientos
          ? <BarrasMensuales meses={serie.map((mes) => ({ mes: mes.etiqueta, ingresos: mes.ingresos, gastos: mes.gastos }))} />
          : <p className="grafico-vacio">Aún no hay movimientos para graficar</p>}
      </section>

      <section className="panel" aria-labelledby="familia-gastos-categoria">
        <h2 id="familia-gastos-categoria">Gastos por categoría</h2>
        {gastos.length === 0 ? <p className="grafico-vacio">Sin gastos este mes</p> : (
          <>
            <Dona segmentos={gastos.map((categoria) => ({ nombre: categoria.categoriaNombre, valor: categoria.total }))}
              porcentaje={gastos[0]?.porcentaje ?? 0} etiqueta={gastos[0]?.categoriaNombre ?? 'gastos'} />
            <p className="muted">El centro muestra el porcentaje de la mayor categoría.</p>
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="familia-ingresos-categoria">
        <h2 id="familia-ingresos-categoria">Ingresos por categoría</h2>
        {ingresos.length === 0 ? <p className="grafico-vacio">Sin ingresos este mes</p> : (
          <>
            <Dona segmentos={ingresos.map((categoria) => ({ nombre: categoria.categoriaNombre, valor: categoria.total }))}
              porcentaje={ingresos[0]?.porcentaje ?? 0} etiqueta={ingresos[0]?.categoriaNombre ?? 'ingresos'} />
            <p className="muted">El centro muestra el porcentaje de la mayor categoría.</p>
          </>
        )}
      </section>
    </>
  );
}
