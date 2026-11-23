import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Alerta } from '../../shared/ui/ui';
import { BarraProgreso, EncabezadoOscuro, EtiquetaEstado, NavegacionInferior } from '../../shared/ui/graficos';
import { formatearMes } from '../../shared/format/fechas';
import { useAuth } from '../auth/AuthContext';
import { obtenerResumenFamiliar, ResumenFamiliar } from './api';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

export default function ResumenFamiliarPage() {
  const { id } = useParams<{ id: string }>();
  const { contexto } = useAuth();
  const [resumen, setResumen] = useState<ResumenFamiliar | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const espacioFamilia = contexto?.espacios.find((espacio) => espacio.tipo === 'FAMILIAR');
  const movimientosHref = espacioFamilia ? `/movimientos?espacioId=${espacioFamilia.id}` : '/movimientos';

  useEffect(() => {
    if (!id) return;
    let vigente = true;
    setCargando(true);
    setError(null);
    obtenerResumenFamiliar(id)
      .then((datos) => { if (vigente) setResumen(datos); })
      .catch((fallo: unknown) => { if (vigente) setError(mensajeError(fallo)); })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [id]);

  const moneda = resumen?.monedaCodigo ?? 'MXN';
  const hayMovimientos = resumen !== null && (resumen.ingresos > 0 || resumen.gastos > 0);
  const balance = resumen ? resumen.ingresos - resumen.gastos : 0;

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Resumen familiar" regreso="/familia"
        detalle={resumen ? `${resumen.nombre} · ${formatearMes(resumen.mes)}` : 'Situación del hogar'} />
      <main id="contenido-principal" className="aplicacion-movil__contenido resumen-familiar">
        {error ? <Alerta descartable alCerrar={() => setError(null)}>{error}</Alerta> : null}
        {cargando ? <p className="cargando-lista" role="status">Cargando resumen…</p> : null}
        {!cargando && !error && resumen ? (
          <>
            <section className="panel resumen-familiar__saldo" aria-labelledby="saldo-familiar">
              <h2 id="saldo-familiar">Saldo del hogar</h2>
              <strong className="resumen-familiar__saldo-valor">{dinero(resumen.saldo, moneda)}</strong>
              <p className="muted">Suma del saldo de todas las cuentas de la familia</p>
            </section>

            <section className="panel" aria-labelledby="flujo-familiar">
              <div className="inicio__titulo-seccion">
                <h2 id="flujo-familiar">Ingresos y gastos</h2>
                <Link to={movimientosHref}>Ver movimientos</Link>
              </div>
              {hayMovimientos ? (
                <dl className="inicio__balance" aria-label={`Resumen de ${formatearMes(resumen.mes)}`}>
                  <div><dt>Ingresos de <span className="fecha">{formatearMes(resumen.mes)}</span></dt><dd>{dinero(resumen.ingresos, moneda)}</dd></div>
                  <div><dt>Gastos</dt><dd>{dinero(resumen.gastos, moneda)}</dd></div>
                  <div>
                    <dt>Balance</dt>
                    <dd className={balance < 0 ? 'inicio__balance--negativo' : 'inicio__balance--positivo'}>
                      {balance < 0 ? '−' : '+'}{dinero(Math.abs(balance), moneda)}
                      <span className="inicio__balance-texto">{balance < 0 ? ' en contra' : ' a favor'}</span>
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="muted">Aún no hay movimientos este mes. <Link to={movimientosHref}>Registra el primero</Link>.</p>
              )}
            </section>

            <section className="panel" aria-labelledby="presupuestos-familiares">
              <h2 id="presupuestos-familiares">Presupuestos del mes</h2>
              {resumen.presupuestos.length === 0
                ? <p className="muted">No hay presupuestos este mes</p>
                : (
                  <ul className="lista resumen-familiar__presupuestos">
                    {resumen.presupuestos.map((presupuesto) => (
                      <li key={presupuesto.id}>
                        <span>
                          <strong>{presupuesto.categoriaNombre}</strong>
                          <small>{dinero(presupuesto.gastado, moneda)} de {dinero(presupuesto.limite, moneda)}</small>
                        </span>
                        <BarraProgreso porcentaje={presupuesto.porcentajeConsumo}
                          etiqueta={`Consumo de ${presupuesto.categoriaNombre}`}
                          estado={presupuesto.porcentajeConsumo > 100 ? 'error' : presupuesto.porcentajeConsumo >= 80 ? 'advertencia' : 'normal'} />
                        <EtiquetaEstado porcentaje={presupuesto.porcentajeConsumo} />
                      </li>
                    ))}
                  </ul>
                )}
            </section>

            <section className="panel" aria-labelledby="aportes-familiares">
              <h2 id="aportes-familiares">Aportes a metas</h2>
              <p>Este mes la familia aportó <strong>{dinero(resumen.aportes, moneda)}</strong> a sus metas de ahorro.</p>
            </section>
          </>
        ) : null}
      </main>
      <NavegacionInferior />
    </div>
  );
}
