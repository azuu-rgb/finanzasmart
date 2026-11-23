import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../features/auth/AuthContext';
import { Campana } from '../../../features/notificaciones/Campana';
import { Logo } from '../ui';
import { formatearMes, SIN_FECHA } from '../../format/fechas';
import { useMediaQuery } from '../useMediaQuery';
import './graficos.css';

export const COLORES_GRAFICOS = ['#b98a3e', '#8fc4bf', '#12262a', '#9a7030', '#5b6b6e', '#d4b77a'];

export interface SegmentoGrafico {
  nombre: string;
  valor: number;
  color?: string;
}

export function Dona({ segmentos, porcentaje, etiqueta = 'gastado' }: {
  segmentos: SegmentoGrafico[];
  porcentaje: number;
  etiqueta?: string;
}) {
  const total = segmentos.reduce((suma, segmento) => suma + Math.max(0, segmento.valor), 0);
  const etiquetaAria = total === 0
    ? 'Aún no hay datos para graficar'
    : `${Math.round(porcentaje)}% ${etiqueta}; ${segmentos.length} categorías`;
  if (total === 0) return <p className="grafico-vacio">Aún no hay datos para graficar</p>;

  const radio = 39;
  const circunferencia = 2 * Math.PI * radio;
  let recorrido = 0;
  return (
    <figure className="grafico-dona">
      <svg viewBox="0 0 100 100" role="img" aria-label={etiquetaAria}>
        <circle cx="50" cy="50" r={radio} fill="none" stroke="#e6eaea" strokeWidth="12" />
        {segmentos.map((segmento, indice) => {
          const fraccion = Math.max(0, segmento.valor) / total;
          const offset = recorrido;
          recorrido += fraccion * circunferencia;
          return (
            <circle key={segmento.nombre} cx="50" cy="50" r={radio} fill="none"
              stroke={segmento.color ?? COLORES_GRAFICOS[indice % COLORES_GRAFICOS.length]} strokeWidth="12"
              strokeDasharray={`${fraccion * circunferencia} ${circunferencia}`}
              strokeDashoffset={-offset} transform="rotate(-90 50 50)" />
          );
        })}
        <text x="50" y="47" textAnchor="middle" className="grafico-dona__porcentaje">{Math.round(porcentaje)}%</text>
        <text x="50" y="61" textAnchor="middle" className="grafico-dona__etiqueta">{etiqueta}</text>
      </svg>
    </figure>
  );
}

export function Anillo({ porcentaje, tamano = 68, etiqueta = 'Progreso' }: {
  porcentaje: number;
  tamano?: 68 | 84;
  etiqueta?: string;
}) {
  const valor = Math.max(0, Math.min(100, porcentaje));
  const radio = 42;
  const circunferencia = 2 * Math.PI * radio;
  return (
    <span className={`grafico-anillo-contenedor${tamano === 84 ? ' grafico-anillo-contenedor--grande' : ''}`}>
      <svg className="grafico-anillo" viewBox="0 0 100 100" role="img"
        aria-label={`${etiqueta}: ${Math.round(valor)}%`}>
        <circle cx="50" cy="50" r={radio} fill="none" stroke="#e6eaea" strokeWidth="10" />
        <circle cx="50" cy="50" r={radio} fill="none" stroke={valor >= 100 ? '#1f7a4d' : '#b98a3e'}
          strokeWidth="10" strokeLinecap="round" strokeDasharray={`${circunferencia * valor / 100} ${circunferencia}`}
          transform="rotate(-90 50 50)" />
        <text x="50" y="55" textAnchor="middle" className="grafico-anillo__texto">{Math.round(valor)}%</text>
      </svg>
    </span>
  );
}

export function BarraProgreso({ porcentaje, etiqueta, marca, estado = 'normal', className = '' }: {
  porcentaje: number;
  etiqueta: string;
  marca?: number;
  estado?: 'normal' | 'exito' | 'advertencia' | 'error';
  className?: string;
}) {
  const valor = Math.max(0, porcentaje);
  return (
    <div className={`grafico-barra grafico-barra--${estado} ${className}`} role="progressbar" aria-label={etiqueta}
      aria-valuenow={Math.min(100, Math.round(valor))} aria-valuemin={0} aria-valuemax={100}>
      {marca !== undefined ? <span className="grafico-barra__marca" style={{ left: `${Math.min(100, Math.max(0, marca))}%` }} aria-hidden="true" /> : null}
      <span className="grafico-barra__relleno" style={{ width: `${Math.min(100, valor)}%` }} />
    </div>
  );
}

export interface MesBarras {
  mes: string;
  ingresos: number;
  gastos: number;
}

/** Redondea hacia arriba a 1, 2, 2.5, 5 o 10 × 10ⁿ para que las líneas del eje caigan en números redondos. */
export function maximoRedondo(valor: number): number {
  if (!(valor > 0)) return 1;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  const paso = [1, 2, 2.5, 5, 10].find((factor) => factor * potencia >= valor) ?? 10;
  return paso * potencia;
}

/** Etiqueta corta para el eje: 10000 → "10 mil", 1500000 → "1.5 M". Cabe dentro del margen izquierdo. */
export function etiquetaMonto(valor: number): string {
  // Formato propio (no notation: 'compact'): cada navegador abrevia distinto ("10 k" vs "10 mil").
  const corto = (n: number) => new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 }).format(n);
  const absoluto = Math.abs(valor);
  if (absoluto >= 1_000_000) return `${corto(valor / 1_000_000)} M`;
  if (absoluto >= 1_000) return `${corto(valor / 1_000)} mil`;
  return corto(valor);
}

export function BarrasMensuales({ meses }: { meses: MesBarras[] }) {
  if (meses.length === 0) return <p className="grafico-vacio">Aún no hay movimientos para graficar</p>;
  const maximo = maximoRedondo(Math.max(...meses.flatMap((mes) => [mes.ingresos, mes.gastos])));
  // Margen izquierdo de 58 unidades reservado para las etiquetas del eje: nada se dibuja fuera del recuadro.
  const x = (indice: number) => 62 + indice * 46;
  const base = 136;
  const altura = 104;
  const resumido = meses.map((mes) => `${mes.mes}: ingresos ${mes.ingresos}, gastos ${mes.gastos}`).join('; ');
  return (
    <figure className="grafico-mensual">
      <svg viewBox="0 0 340 170" role="img" aria-label={`Ingresos y gastos de ${meses.length} meses. ${resumido}`}>
        {[0, 0.5, 1].map((p) => <g key={p}>
          <line x1="58" x2="334" y1={base - altura * p} y2={base - altura * p} className="grafico-eje" />
          <text x="52" y={base - altura * p + 4} textAnchor="end" className="grafico-eje__texto">{etiquetaMonto(maximo * p)}</text>
        </g>)}
        {meses.map((mes, indice) => (
          <g key={`${mes.mes}-${indice}`}>
            <rect x={x(indice)} y={base - altura * mes.ingresos / maximo} width="12" height={altura * mes.ingresos / maximo} rx="3" fill="#12262a" />
            <rect x={x(indice) + 15} y={base - altura * mes.gastos / maximo} width="12" height={altura * mes.gastos / maximo} rx="3" fill="#b98a3e" />
            <text x={x(indice) + 13} y="157" textAnchor="middle" className="grafico-eje__texto grafico-mensual__mes-completo">{mes.mes}</text>
            <text x={x(indice) + 13} y="157" textAnchor="middle" className="grafico-eje__texto grafico-mensual__mes-corto">{mes.mes.slice(0, 3)}</text>
          </g>
        ))}
      </svg>
      <figcaption className="grafico-leyenda">
        <span><i className="grafico-leyenda__tinta" />Ingresos</span>
        <span><i className="grafico-leyenda__oro" />Gastos</span>
      </figcaption>
    </figure>
  );
}

export interface PuntoAcumulado {
  fecha: string;
  acumulado: number;
}

/** Eje de la gráfica: fechas ISO → "Noviembre 2026"; etiquetas que no son fecha se muestran tal cual. */
function etiquetaEje(fecha: string) {
  const texto = formatearMes(fecha);
  return texto === SIN_FECHA ? fecha : texto;
}

export function LineaAcumulada({ aportes, plan, objetivo }: {
  aportes: PuntoAcumulado[];
  plan?: PuntoAcumulado[];
  objetivo: number;
}) {
  if (aportes.length === 0) return <p className="grafico-vacio">Aún no hay aportes para graficar</p>;
  const valores = [...aportes.map((punto) => punto.acumulado), ...(plan ?? []).map((punto) => punto.acumulado), objetivo];
  const maximo = Math.max(1, ...valores);
  const escalaY = (valor: number) => 118 - Math.max(0, valor) / maximo * 92;
  const escalaX = (indice: number, total: number) => 28 + (total <= 1 ? 260 : indice * 260 / (total - 1));
  const puntosAporte = aportes.map((punto, indice) => `${escalaX(indice, aportes.length)},${escalaY(punto.acumulado)}`).join(' ');
  const puntosPlan = plan?.map((punto, indice) => `${escalaX(indice, plan.length)},${escalaY(punto.acumulado)}`).join(' ');
  const resumen = `${aportes.length} aportes; total actual ${aportes.at(-1)?.acumulado ?? 0}; objetivo ${objetivo}`;
  const area = `${escalaX(0, aportes.length)},118 ${puntosAporte} ${escalaX(aportes.length - 1, aportes.length)},118`;
  return (
    <figure className="grafico-linea">
      <svg viewBox="0 0 320 150" role="img" aria-label={`Aportes acumulados y plan de ahorro. ${resumen}`}>
        <line x1="28" x2="300" y1={escalaY(objetivo)} y2={escalaY(objetivo)} className="grafico-meta" />
        <polygon points={area} className="grafico-linea__area" />
        {puntosPlan ? <polyline points={puntosPlan} className="grafico-linea__plan" /> : null}
        <polyline points={puntosAporte} className="grafico-linea__real" />
        {aportes.map((punto, indice) => indice === aportes.length - 1
          ? <g key={punto.fecha}>
            <circle cx={escalaX(indice, aportes.length)} cy={escalaY(punto.acumulado)} r="4" className="grafico-linea__punto" />
            <text x={Math.min(260, escalaX(indice, aportes.length) + 8)} y={escalaY(punto.acumulado) - 7} className="grafico-linea__etiqueta">{punto.acumulado}</text>
          </g> : null)}
        <text x="28" y="143" className="grafico-eje__texto fecha">{etiquetaEje(aportes[0].fecha)}</text>
        {etiquetaEje(aportes[0].fecha) !== etiquetaEje(aportes.at(-1)?.fecha ?? '')
          ? <text x="300" y="143" textAnchor="end" className="grafico-eje__texto fecha">{etiquetaEje(aportes.at(-1)?.fecha ?? '')}</text>
          : null}
      </svg>
      <figcaption className="grafico-leyenda">
        <span><i className="grafico-leyenda__tinta" />Aportes reales</span>
        {plan?.length ? <span><i className="grafico-leyenda__linea-oro" />Plan</span> : <span>Plan lineal no disponible</span>}
        <span><i className="grafico-leyenda__linea-meta" />Meta</span>
      </figcaption>
    </figure>
  );
}

export interface SegmentoApilado {
  nombre: string;
  valor: number;
  color?: string;
}

export function BarraApilada({ segmentos }: { segmentos: SegmentoApilado[] }) {
  const total = segmentos.reduce((suma, segmento) => suma + Math.max(0, segmento.valor), 0);
  if (total <= 0) return <p className="grafico-vacio">Aún no hay gastos por integrante para graficar</p>;
  return (
    <figure className="grafico-apilado" role="img"
      aria-label={`Gastos por integrante: ${segmentos.map((s) => `${s.nombre} ${Math.round(s.valor / total * 100)}%`).join(', ')}`}>
      <div className="grafico-apilado__barra" aria-hidden="true">
        {segmentos.filter((s) => s.valor > 0).map((segmento, indice) => (
          <span key={segmento.nombre} style={{
            width: `${segmento.valor / total * 100}%`,
            background: segmento.color ?? COLORES_GRAFICOS[indice % COLORES_GRAFICOS.length],
          }} />
        ))}
      </div>
      <figcaption className="grafico-apilado__leyenda">
        {segmentos.filter((s) => s.valor > 0).map((segmento, indice) => (
          <span key={segmento.nombre}>
            <i style={{ background: segmento.color ?? COLORES_GRAFICOS[indice % COLORES_GRAFICOS.length] }} />
            {segmento.nombre} · {Math.round(segmento.valor / total * 100)}%
          </span>
        ))}
      </figcaption>
    </figure>
  );
}

export type EstadoPresupuesto = 'orden' | 'cerca' | 'excedido';

/** Excedido solo al pasar del límite; "cerca" desde el umbral de alerta del presupuesto (80 % si no se indica). */
export function estadoPresupuesto(porcentaje: number, umbral = 80): EstadoPresupuesto {
  if (porcentaje > 100) return 'excedido';
  if (porcentaje >= umbral) return 'cerca';
  return 'orden';
}

export function EtiquetaEstado({ porcentaje, umbral }: { porcentaje: number; umbral?: number }) {
  const estado = estadoPresupuesto(porcentaje, umbral);
  const texto = {
    orden: 'En orden',
    cerca: 'Cerca del límite',
    excedido: 'Excedido',
  }[estado];
  const icono = { orden: '✓', cerca: '!', excedido: '×' }[estado];
  return <span className={`etiqueta-estado etiqueta-estado--${estado}`}><span aria-hidden="true">{icono}</span> {texto}</span>;
}

const navItems = [
  { ruta: '/inicio', texto: 'Inicio', icono: '⌂' },
  { ruta: '/movimientos', texto: 'Movimientos', icono: '⇄' },
  { ruta: '/presupuestos', texto: 'Presupuestos', icono: '▤' },
  { ruta: '/metas', texto: 'Metas', icono: '◎' },
  { ruta: '/familia', texto: 'Familia', icono: '♧' },
];

export function NavegacionInferior() {
  const location = useLocation();
  const navigate = useNavigate();
  const { salir } = useAuth();
  const [saliendo, setSaliendo] = useState(false);
  const esTableta = useMediaQuery('tablet');
  const esEscritorio = useMediaQuery('desktop');
  const esAncho = useMediaQuery('wide');
  const layout = esAncho ? 'wide' : esEscritorio ? 'desktop' : esTableta ? 'tablet' : 'mobile';

  useEffect(() => {
    document.documentElement.dataset.breakpoint = layout;
    return () => { delete document.documentElement.dataset.breakpoint; };
  }, [layout]);

  const enlaces = navItems.map((item) => {
    const activa = location.pathname === item.ruta || (item.ruta === '/metas' && location.pathname.startsWith('/metas/'));
    return (
      <Link key={item.ruta} to={item.ruta} aria-current={activa ? 'page' : undefined}
        className={activa ? 'navegacion__enlace navegacion__enlace--activo' : 'navegacion__enlace'}>
        <span className="navegacion__icono" aria-hidden="true">{item.icono}</span>
        <span>{item.texto}</span>
      </Link>
    );
  });

  if (!esEscritorio) {
    return (
      <nav className="navegacion-inferior" aria-label="Navegación principal">{enlaces}</nav>
    );
  }

  return (
    <aside className="menu-lateral">
      <Logo />
      <nav aria-label="Navegación principal">{enlaces}</nav>
      <div className="menu-lateral__pie">
        <Link to="/perfil" aria-current={location.pathname === '/perfil' ? 'page' : undefined}
          className={location.pathname === '/perfil' ? 'navegacion__enlace navegacion__enlace--activo' : 'navegacion__enlace'}>
          <span className="navegacion__icono" aria-hidden="true">♙</span><span>Mi perfil</span>
        </Link>
        <button type="button" className="navegacion__enlace menu-lateral__salir" disabled={saliendo} aria-busy={saliendo || undefined}
          onClick={async () => {
            if (saliendo) return;
            setSaliendo(true);
            await salir();
            navigate('/login', { replace: true });
          }}>
          <span className="navegacion__icono" aria-hidden="true">↪</span><span>Cerrar sesión</span>
        </button>
      </div>
    </aside>
  );
}

export function EncabezadoOscuro({ titulo, detalle, regreso, acciones, children, className = '' }: {
  titulo: string;
  detalle?: React.ReactNode;
  regreso?: string;
  acciones?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={`encabezado-oscuro ${className}`.trim()}>
      {regreso ? <Link className="encabezado-oscuro__regreso" to={regreso} aria-label="Volver">←</Link> : null}
      <div className="encabezado-oscuro__acciones">
        <Campana />
        {acciones}
      </div>
      <h1>{titulo}</h1>
      {detalle ? <p>{detalle}</p> : null}
      {children ? <div className="encabezado-oscuro__contenido">{children}</div> : null}
    </header>
  );
}

export function EtiquetaEstadoMeta({ estado }: { estado: string }) {
  const etiquetas: Record<string, { texto: string; icono: string }> = {
    ACTIVA: { texto: 'Activa', icono: '●' },
    PAUSADA: { texto: 'Pausada', icono: 'Ⅱ' },
    LOGRADA: { texto: 'Lograda', icono: '✓' },
    CANCELADA: { texto: 'Cancelada', icono: '×' },
  };
  const item = etiquetas[estado] ?? { texto: estado, icono: '•' };
  return <span className={`etiqueta-meta etiqueta-meta--${estado.toLowerCase()}`}><span aria-hidden="true">{item.icono}</span> {item.texto}</span>;
}
