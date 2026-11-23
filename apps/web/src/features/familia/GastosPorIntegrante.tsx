import { useEffect, useState } from 'react';
import { Alerta, Boton } from '../../shared/ui/ui';
import { BarraApilada } from '../../shared/ui/graficos';
import { SelectorMes } from '../../shared/ui/SelectorMes';
import { formatearMes, mesISO } from '../../shared/format/fechas';
import { listarMovimientos, Movimiento } from '../movimientos/api';

const POR_PAGINA = 100;
const PAGINAS_MAXIMAS = 20; // tope de seguridad: 2,000 gastos en un mes

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

function rangoDelMes(mes: string) {
  const [anio, numero] = mes.split('-').map(Number);
  return { desde: `${mes}-01`, hasta: `${mes}-${String(new Date(anio, numero, 0).getDate()).padStart(2, '0')}` };
}

/** Todos los gastos del mes (recorre las páginas del historial de P2-05). */
async function gastosDelMes(espacioId: string, mes: string): Promise<Movimiento[]> {
  const rango = rangoDelMes(mes);
  const todos: Movimiento[] = [];
  for (let pagina = 1; pagina <= PAGINAS_MAXIMAS; pagina += 1) {
    const r = await listarMovimientos({ espacioId, tipo: 'GASTO', ...rango, pagina, limite: POR_PAGINA });
    todos.push(...r.items);
    if (todos.length >= r.total || r.items.length < POR_PAGINA) break;
  }
  return todos;
}

export interface GastoIntegrante { nombre: string; total: number }

export function agruparPorIntegrante(gastos: Movimiento[]): GastoIntegrante[] {
  const totales = new Map<string, GastoIntegrante>();
  for (const gasto of gastos) {
    const clave = gasto.registradoPor;
    const actual = totales.get(clave) ?? { nombre: gasto.integrante?.trim() || 'Integrante sin nombre', total: 0 };
    actual.total += gasto.monto;
    totales.set(clave, actual);
  }
  return [...totales.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
}

/**
 * Gráfica "Gastos por integrante" de la familia. Los datos salen de los movimientos del espacio familiar;
 * la API ya aplica los permisos: un EDITOR solo recibe sus propios movimientos.
 */
export function GastosPorIntegrante({ espacioId, rol, moneda }: { espacioId: string; rol: string | null; moneda: string }) {
  const [mes, setMes] = useState(() => mesISO());
  const [integrantes, setIntegrantes] = useState<GastoIntegrante[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reintento, setReintento] = useState(0);
  const soloPropios = rol === 'EDITOR';
  const total = integrantes.reduce((suma, integrante) => suma + integrante.total, 0);

  useEffect(() => {
    let vigente = true;
    setCargando(true);
    setError(null);
    gastosDelMes(espacioId, mes)
      .then((gastos) => { if (vigente) setIntegrantes(agruparPorIntegrante(gastos)); })
      .catch((e: unknown) => { if (vigente) setError(e instanceof Error ? e.message : 'No pudimos cargar los gastos de la familia'); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [espacioId, mes, reintento]);

  return (
    <>
      <SelectorMes id="mes-familia" claseContenedor="familia__mes" valor={mes} alCambiar={setMes} />
      {soloPropios ? <p className="muted">Como integrante solo ves tus propios gastos.</p> : null}
      {cargando ? <p className="cargando-lista" role="status">Cargando gastos…</p>
        : error ? (
          <Alerta>
            {error}
            <Boton variante="secundario" tamano="compacto" className="familia__reintentar" onClick={() => setReintento((n) => n + 1)}>Reintentar</Boton>
          </Alerta>
        ) : (
          <>
            <BarraApilada segmentos={integrantes.map((integrante) => ({ nombre: integrante.nombre, valor: integrante.total }))} />
            {total > 0 ? (
              <dl className="familia__gastos" aria-label={`Gastos de ${formatearMes(mes)} por integrante`}>
                {integrantes.map((integrante) => (
                  <div key={integrante.nombre}>
                    <dt>{integrante.nombre}</dt>
                    <dd>{dinero(integrante.total, moneda)} · {Math.round(integrante.total / total * 100)}%</dd>
                  </div>
                ))}
                <div className="familia__gastos-total"><dt>Total de <span className="fecha">{formatearMes(mes)}</span></dt><dd>{dinero(total, moneda)}</dd></div>
              </dl>
            ) : null}
          </>
        )}
    </>
  );
}
