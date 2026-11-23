import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { Alerta, Boton } from '../../../shared/ui/ui';
import {
  Anillo, BarrasMensuales, BarraProgreso, EncabezadoOscuro, EtiquetaEstado, EtiquetaEstadoMeta,
  NavegacionInferior,
} from '../../../shared/ui/graficos';
import { listarPresupuestos, Presupuesto } from '../../presupuestos/api';
import { listarMetas, Meta } from '../../metas/api';
import { formatearMes, mesISO } from '../../../shared/format/fechas';
import { obtenerResumenMensual, ResumenMes } from '../../reportes/resumenMensual';
import { SelectorMes } from '../../../shared/ui/SelectorMes';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

/** Orden de las metas en Inicio: primero las que siguen en curso; las canceladas no se muestran. */
const ORDEN_META: Record<string, number> = { ACTIVA: 0, PAUSADA: 1, LOGRADA: 2 };

function MenuPerfil({ salir }: { salir: () => Promise<void> }) {
  const [abierto, setAbierto] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const contenedor = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!abierto) return;
    const cerrarFuera = (evento: PointerEvent) => {
      if (evento.target instanceof Node && !contenedor.current?.contains(evento.target)) setAbierto(false);
    };
    const cerrarEscape = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') setAbierto(false);
    };
    document.addEventListener('pointerdown', cerrarFuera);
    document.addEventListener('keydown', cerrarEscape);
    return () => {
      document.removeEventListener('pointerdown', cerrarFuera);
      document.removeEventListener('keydown', cerrarEscape);
    };
  }, [abierto]);

  const cerrarSesion = async () => {
    if (saliendo) return;
    setSaliendo(true);
    await salir();
    navigate('/login', { replace: true });
  };

  return (
    <div className="inicio__perfil" ref={contenedor}>
      <button type="button" className="inicio__perfil-boton" aria-label="Abrir opciones de perfil"
        aria-expanded={abierto} aria-haspopup="true" onClick={() => setAbierto((valor) => !valor)}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5.5 20c.4-4 2.8-6 6.5-6s6.1 2 6.5 6" />
        </svg>
      </button>
      {abierto ? (
        <div className="inicio__perfil-menu" role="group" aria-label="Opciones de perfil">
          <Link to="/perfil" onClick={() => setAbierto(false)}>Modificar perfil</Link>
          <button type="button" disabled={saliendo} aria-busy={saliendo || undefined} onClick={() => void cerrarSesion()}>
            {saliendo ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function InicioPage() {
  const { contexto, salir } = useAuth();
  const location = useLocation();
  const estado = (location.state ?? {}) as { bienvenida?: boolean; avisoFamilia?: string };
  const [periodo, setPeriodo] = useState(() => mesISO());
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [serie, setSerie] = useState<ResumenMes[]>([]);
  const [cargandoSerie, setCargandoSerie] = useState(true);
  const [errorSerie, setErrorSerie] = useState<string | null>(null);
  const [reintentoSerie, setReintentoSerie] = useState(0);
  const espacio = contexto?.espacios.find((item) => item.tipo === 'PERSONAL') ?? contexto?.espacios[0];
  const moneda = espacio?.moneda ?? 'MXN';

  useEffect(() => {
    let vigente = true;
    if (!espacio) {
      setCargando(false);
      setPresupuestos([]);
      setMetas([]);
      return () => { vigente = false; };
    }
    setCargando(true);
    setError(null);
    Promise.all([listarPresupuestos(espacio.id, periodo), listarMetas(espacio.id)])
      .then(([presupuestosCargados, metasCargadas]) => {
        if (!vigente) return;
        setPresupuestos(presupuestosCargados);
        setMetas(metasCargadas);
      })
      .catch((e: unknown) => {
        if (vigente) setError(e instanceof Error ? e.message : 'No pudimos cargar el resumen');
      })
      .finally(() => { if (vigente) setCargando(false); });
    return () => { vigente = false; };
  }, [espacio?.id, periodo]);

  // Ingresos y gastos de los últimos 6 meses (hasta el mes elegido). Va aparte para que un fallo aquí
  // no oculte el resto del resumen.
  useEffect(() => {
    let vigente = true;
    if (!espacio) {
      setSerie([]);
      setCargandoSerie(false);
      return () => { vigente = false; };
    }
    setCargandoSerie(true);
    setErrorSerie(null);
    obtenerResumenMensual(espacio.id, periodo)
      .then((datos) => { if (vigente) setSerie(datos); })
      .catch((e: unknown) => {
        if (vigente) setErrorSerie(e instanceof Error ? e.message : 'No pudimos cargar tus ingresos y gastos');
      })
      .finally(() => { if (vigente) setCargandoSerie(false); });
    return () => { vigente = false; };
  }, [espacio?.id, periodo, reintentoSerie]);

  const hayMovimientos = serie.some((mes) => mes.ingresos > 0 || mes.gastos > 0);
  const mesElegido = serie.find((mes) => mes.mes === periodo);
  const balance = mesElegido ? mesElegido.ingresos - mesElegido.gastos : 0;

  const activos = useMemo(() => presupuestos.filter((p) => p.activo), [presupuestos]);
  const totalLimites = activos.reduce((suma, p) => suma + p.limite, 0);
  const totalGastado = activos.reduce((suma, p) => suma + p.gastado, 0);
  const metasVisibles = useMemo(() => metas
    .filter((meta) => meta.estado in ORDEN_META)
    .sort((a, b) => ORDEN_META[a.estado] - ORDEN_META[b.estado]), [metas]);
  const presupuestoRestante = Math.max(0, totalLimites - totalGastado);
  // Avisa con el umbral que configuró cada presupuesto (no un 80 % fijo); el más consumido primero.
  const alertaPresupuesto = activos
    .filter((p) => p.porcentajeConsumo >= p.umbralAlertaPct)
    .sort((a, b) => b.porcentajeConsumo - a.porcentajeConsumo)[0];
  if (!contexto) return null;
  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro
        className="encabezado-inicio"
        titulo={`${estado.bienvenida ? 'Te damos la bienvenida' : 'Hola'}, ${contexto.usuario.nombres}`}
        acciones={(
          <div className="inicio__controles">
            <SelectorMes id="mes-inicio" variante="sobre-oscuro" claseContenedor="inicio__mes" valor={periodo} alCambiar={setPeriodo} />
            <MenuPerfil salir={salir} />
          </div>
        )}
      >
        <p className="inicio__disponible-etiqueta">DISPONIBLE ESTE MES</p>
        {cargandoSerie ? <strong className="inicio__disponible" role="status">Calculando…</strong>
          : errorSerie || !mesElegido ? <strong className="inicio__disponible">—</strong>
          : <strong className="inicio__disponible">{balance < 0 ? '−' : ''}{dinero(Math.abs(balance), moneda)}</strong>}
        <small>
          {balance < 0 && !cargandoSerie ? 'Gastaste más de lo que ingresaste en ' : 'Ingresos menos gastos de '}
          <span className="fecha">{formatearMes(periodo)}</span>
        </small>
        {activos.length > 0 ? (
          <small className="inicio__disponible-presupuesto">Te quedan {dinero(presupuestoRestante, moneda)} de tus presupuestos del mes</small>
        ) : null}
      </EncabezadoOscuro>
      <main id="contenido-principal" className="aplicacion-movil__contenido inicio__contenido">
        {estado.bienvenida ? <Alerta tipo="exito">Tu cuenta quedó verificada. A partir de ahora entras solo con tu correo y contraseña.</Alerta> : null}
        {estado.avisoFamilia ? <Alerta>El código de familia que usaste ya no era válido, así que no te unimos a la familia. Pídele a tu administrador uno nuevo.</Alerta> : null}
        {error ? <Alerta>{error}</Alerta> : null}
        {cargando ? <p className="cargando-lista inicio__esqueleto" role="status">Cargando tu resumen…</p> : null}
        {!cargando && !error ? (
          <>
            <section className="panel" aria-labelledby="grafica-mensual">
              <div className="inicio__titulo-seccion">
                <h2 id="grafica-mensual">Ingresos y gastos</h2>
                <Link to="/movimientos">Ver movimientos</Link>
              </div>
              {cargandoSerie ? <p className="cargando-lista" role="status">Cargando ingresos y gastos…</p>
                : errorSerie ? (
                  <Alerta>
                    {errorSerie}
                    <Boton variante="secundario" tamano="compacto" className="inicio__reintentar"
                      onClick={() => setReintentoSerie((n) => n + 1)}>Reintentar</Boton>
                  </Alerta>
                ) : (
                  <>
                    <BarrasMensuales meses={hayMovimientos
                      ? serie.map((mes) => ({ mes: mes.etiqueta, ingresos: mes.ingresos, gastos: mes.gastos }))
                      : []} />
                    {mesElegido && hayMovimientos ? (
                      <dl className="inicio__balance" aria-label={`Resumen de ${formatearMes(periodo)}`}>
                        <div><dt>Ingresos de <span className="fecha">{formatearMes(periodo)}</span></dt><dd>{dinero(mesElegido.ingresos, moneda)}</dd></div>
                        <div><dt>Gastos</dt><dd>{dinero(mesElegido.gastos, moneda)}</dd></div>
                        <div>
                          <dt>Balance</dt>
                          <dd className={balance < 0 ? 'inicio__balance--negativo' : 'inicio__balance--positivo'}>
                            {balance < 0 ? '−' : '+'}{dinero(Math.abs(balance), moneda)}
                            <span className="inicio__balance-texto">{balance < 0 ? ' en contra' : ' a favor'}</span>
                          </dd>
                        </div>
                      </dl>
                    ) : null}
                  </>
                )}
            </section>
            {alertaPresupuesto ? (
              <section className="panel inicio__alerta-presupuesto" aria-labelledby="alerta-presupuesto">
                <h2 id="alerta-presupuesto">Atención a tu presupuesto</h2>
                <p><strong>{alertaPresupuesto.categoriaNombre}</strong> va al {alertaPresupuesto.porcentajeConsumo}% de su límite</p>
                <BarraProgreso porcentaje={alertaPresupuesto.porcentajeConsumo} etiqueta={`Consumo de ${alertaPresupuesto.categoriaNombre}`}
                  marca={alertaPresupuesto.umbralAlertaPct}
                  estado={alertaPresupuesto.porcentajeConsumo > 100 ? 'error' : 'advertencia'} />
                <p className="muted">Disponible: {dinero(Math.max(0, alertaPresupuesto.limite - alertaPresupuesto.gastado), moneda)}</p>
                <EtiquetaEstado porcentaje={alertaPresupuesto.porcentajeConsumo} umbral={alertaPresupuesto.umbralAlertaPct} />
              </section>
            ) : null}
            <section className="panel inicio__metas" aria-labelledby="tus-metas">
              <div className="inicio__titulo-seccion"><h2 id="tus-metas">Tus metas</h2><Link to="/metas">Ver todas</Link></div>
              {metasVisibles.length === 0 ? <p className="muted">Aún no tienes metas. Crea una meta de ahorro para comenzar.</p> : (
                <ul className="lista inicio__metas-lista" aria-label={`${metasVisibles.length} ${metasVisibles.length === 1 ? 'meta' : 'metas'}`}>
                  {metasVisibles.map((meta) => (
                    <li key={meta.id} className="inicio__meta">
                      <Anillo porcentaje={meta.porcentaje} etiqueta={`Progreso de ${meta.nombre}`} />
                      <span>
                        <span className="inicio__meta-titulo">
                          <Link to={`/metas/${meta.id}`} className="inicio__meta-nombre">{meta.nombre}</Link>
                          {meta.estado !== 'ACTIVA' ? <EtiquetaEstadoMeta estado={meta.estado} /> : null}
                        </span>
                        <small>{dinero(meta.aportado, moneda)} de {dinero(meta.montoObjetivo, moneda)}</small>
                        <BarraProgreso porcentaje={meta.porcentaje} etiqueta={`Progreso de ${meta.nombre}`}
                          estado={meta.porcentaje >= 100 ? 'exito' : 'normal'} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
        {contexto.espacios.some((item) => item.tipo === 'FAMILIAR') ? null : (
          <p className="muted inicio__familia-link"><Link to="/familia">Crear o unirte a una familia</Link></p>
        )}
      </main>
      <NavegacionInferior />
    </div>
  );
}
