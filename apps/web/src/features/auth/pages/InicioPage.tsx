import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../AuthContext';
import { Alerta, Boton } from '../../../shared/ui/ui';
import {
  Anillo, BarrasMensuales, BarraProgreso, EncabezadoOscuro, EtiquetaEstado,
  NavegacionInferior,
} from '../../../shared/ui/graficos';
import { listarPresupuestos, Presupuesto } from '../../presupuestos/api';
import { listarMetas, Meta } from '../../metas/api';

function mesActual() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
}

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

export default function InicioPage() {
  const { contexto, salir } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const estado = (location.state ?? {}) as { bienvenida?: boolean; avisoFamilia?: string };
  const [periodo, setPeriodo] = useState(mesActual);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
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

  const activos = useMemo(() => presupuestos.filter((p) => p.activo), [presupuestos]);
  const totalLimites = activos.reduce((suma, p) => suma + p.limite, 0);
  const totalGastado = activos.reduce((suma, p) => suma + p.gastado, 0);
  const disponible = Math.max(0, totalLimites - totalGastado);
  const alertaPresupuesto = activos
    .filter((p) => p.porcentajeConsumo >= 80)
    .sort((a, b) => b.porcentajeConsumo - a.porcentajeConsumo)[0];

  if (!contexto) return null;
  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro
        titulo={`${estado.bienvenida ? '¡Bienvenida' : 'Hola'}, ${contexto.usuario.nombres}`}
        acciones={<Boton variante="secundario" onClick={async () => { await salir(); nav('/login', { replace: true }); }}>Cerrar sesión</Boton>}
      >
        <div className="inicio__selector">
          <label htmlFor="mes-inicio">Mes</label>
          <input id="mes-inicio" type="month" value={periodo} onChange={(evento) => setPeriodo(evento.target.value)} />
        </div>
        <p className="inicio__disponible-etiqueta">DISPONIBLE ESTE MES</p>
        <strong className="inicio__disponible">{dinero(disponible, moneda)}</strong>
        <small>Calculado con tus límites y consumo de presupuestos</small>
      </EncabezadoOscuro>
      <main id="contenido-principal" className="aplicacion-movil__contenido inicio__contenido">
        {estado.bienvenida ? <Alerta tipo="exito">Tu cuenta quedó verificada. A partir de ahora entras solo con tu correo y contraseña.</Alerta> : null}
        {estado.avisoFamilia ? <Alerta>El código de familia que usaste ya no era válido, así que no te unimos a la familia. Pídele a tu administrador uno nuevo.</Alerta> : null}
        {error ? <Alerta>{error}</Alerta> : null}
        {cargando ? <p className="cargando-lista inicio__esqueleto" role="status">Cargando tu resumen…</p> : null}
        {!cargando && !error ? (
          <>
            <section className="panel" aria-labelledby="grafica-mensual">
              <h2 id="grafica-mensual">Ingresos y gastos</h2>
              <BarrasMensuales meses={[]} />
            </section>
            {alertaPresupuesto ? (
              <section className="panel inicio__alerta-presupuesto" aria-labelledby="alerta-presupuesto">
                <h2 id="alerta-presupuesto">Atención a tu presupuesto</h2>
                <p><strong>{alertaPresupuesto.categoriaNombre}</strong> va al {alertaPresupuesto.porcentajeConsumo}% de su límite</p>
                <BarraProgreso porcentaje={alertaPresupuesto.porcentajeConsumo} etiqueta={`Consumo de ${alertaPresupuesto.categoriaNombre}`}
                  estado={alertaPresupuesto.porcentajeConsumo > 100 ? 'error' : 'advertencia'} />
                <p className="muted">Disponible: {dinero(Math.max(0, alertaPresupuesto.limite - alertaPresupuesto.gastado), moneda)}</p>
                <EtiquetaEstado porcentaje={alertaPresupuesto.porcentajeConsumo} />
              </section>
            ) : null}
            <section className="panel inicio__metas" aria-labelledby="tus-metas">
              <div className="inicio__titulo-seccion"><h2 id="tus-metas">Tus metas</h2><Link to="/metas">Ver todas</Link></div>
              {metas.length === 0 ? <p className="muted">Aún no tienes metas. Crea una meta de ahorro para comenzar.</p> : (
                <ul className="lista">
                  {metas.slice(0, 2).map((meta) => (
                    <li key={meta.id} className="inicio__meta">
                      <Anillo porcentaje={meta.porcentaje} />
                      <span><strong>{meta.nombre}</strong><small>{dinero(meta.aportado, moneda)} de {dinero(meta.montoObjetivo, moneda)}</small>
                        <BarraProgreso porcentaje={meta.porcentaje} etiqueta={`Progreso de ${meta.nombre}`} /></span>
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
