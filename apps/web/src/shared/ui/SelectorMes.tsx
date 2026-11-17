import { KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { formatearMes, mesISO, nombreMes, sumarMeses } from '../format/fechas';

const partesMes = (mes: string) => {
  const [anio, numero] = mes.split('-').map(Number);
  return { anio, indice: numero - 1 };
};
const aMesISO = (anio: number, indice: number) => `${anio}-${String(indice + 1).padStart(2, '0')}`;

const Flecha = ({ direccion }: { direccion: 'izquierda' | 'derecha' | 'abajo' }) => (
  <svg viewBox="0 0 12 12" aria-hidden="true" focusable="false" className="selector-mes__icono">
    <path d={direccion === 'izquierda' ? 'M7.5 2.5 4 6l3.5 3.5' : direccion === 'derecha' ? 'M4.5 2.5 8 6l-3.5 3.5' : 'M2.5 4.5 6 8l3.5-3.5'}
      fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * Selector de mes: flechas para el mes anterior/siguiente y un panel con el año y los 12 meses.
 * Muestra "Noviembre 2026" y entrega el valor ISO "2026-11". Reemplaza al <select> nativo,
 * cuya lista larga de meses era difícil de recorrer.
 */
export function SelectorMes({
  valor, alCambiar, etiqueta = 'Mes', id, variante = 'claro', claseContenedor, minimo, maximo,
}: {
  valor: string;
  alCambiar: (mes: string) => void;
  etiqueta?: string;
  id?: string;
  variante?: 'claro' | 'sobre-oscuro';
  claseContenedor?: string;
  /** Mes ISO mínimo permitido (por defecto, 10 años atrás). */
  minimo?: string;
  /** Mes ISO máximo permitido (por defecto, 12 meses adelante). */
  maximo?: string;
}) {
  const automatico = useId();
  const botonId = id ?? automatico;
  const etiquetaId = `${botonId}-etiqueta`;
  const valorId = `${botonId}-valor`;
  const panelId = `${botonId}-panel`;
  const hoy = mesISO();
  const min = minimo ?? sumarMeses(hoy, -120);
  const max = maximo ?? sumarMeses(hoy, 12);
  const fuera = (mes: string) => !mes || mes < min || mes > max;

  const [abierto, setAbierto] = useState(false);
  const [anioVisible, setAnioVisible] = useState(() => partesMes(valor).anio);
  const contenedor = useRef<HTMLDivElement>(null);
  const disparador = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const anterior = sumarMeses(valor, -1);
  const siguiente = sumarMeses(valor, 1);

  const cerrar = (devolverFoco = true) => {
    setAbierto(false);
    if (devolverFoco) disparador.current?.focus();
  };
  const abrir = () => {
    setAnioVisible(partesMes(valor).anio);
    setAbierto(true);
  };
  const elegir = (mes: string) => {
    if (!fuera(mes)) alCambiar(mes);
  };

  // Al abrir, el foco va al mes elegido (o al primero disponible).
  useEffect(() => {
    if (!abierto) return;
    const destino = panel.current?.querySelector<HTMLButtonElement>('.selector-mes__mes[aria-pressed="true"]:not(:disabled)')
      ?? panel.current?.querySelector<HTMLButtonElement>('.selector-mes__mes:not(:disabled)');
    destino?.focus();
  }, [abierto]);

  // Cierra al tocar fuera o con Escape.
  useEffect(() => {
    if (!abierto) return;
    const alTocarFuera = (evento: PointerEvent) => {
      if (evento.target instanceof Node && !contenedor.current?.contains(evento.target)) setAbierto(false);
    };
    const alPulsarTecla = (evento: globalThis.KeyboardEvent) => {
      if (evento.key === 'Escape') { evento.preventDefault(); cerrar(); }
    };
    document.addEventListener('pointerdown', alTocarFuera);
    document.addEventListener('keydown', alPulsarTecla);
    return () => {
      document.removeEventListener('pointerdown', alTocarFuera);
      document.removeEventListener('keydown', alPulsarTecla);
    };
  }, [abierto]);

  // Flechas del teclado dentro de la cuadrícula: ←/→ un mes, ↑/↓ una fila (3 meses), Inicio/Fin.
  const moverFoco = (evento: KeyboardEvent<HTMLDivElement>) => {
    const pasos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    const botones = Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('.selector-mes__mes') ?? []);
    const actual = botones.indexOf(document.activeElement as HTMLButtonElement);
    if (actual < 0) return;
    let destino: number | null = null;
    if (evento.key in pasos) destino = Math.min(11, Math.max(0, actual + pasos[evento.key]));
    if (evento.key === 'Home') destino = 0;
    if (evento.key === 'End') destino = 11;
    if (destino === null) return;
    evento.preventDefault();
    botones[destino]?.focus();
  };

  const minAnio = partesMes(min).anio;
  const maxAnio = partesMes(max).anio;

  return (
    <div ref={contenedor} className={['campo', 'selector-mes', `selector-mes--${variante}`, claseContenedor].filter(Boolean).join(' ')}>
      <span id={etiquetaId} className="selector-mes__etiqueta">{etiqueta}</span>
      <div className="selector-mes__fila">
        <button type="button" className="selector-mes__flecha" disabled={fuera(anterior)}
          aria-label={`Mes anterior: ${formatearMes(anterior)}`} onClick={() => elegir(anterior)}>
          <Flecha direccion="izquierda" />
        </button>
        <button ref={disparador} id={botonId} type="button" className="selector-mes__boton"
          aria-labelledby={`${etiquetaId} ${valorId}`} aria-haspopup="dialog" aria-expanded={abierto}
          aria-controls={abierto ? panelId : undefined} onClick={() => (abierto ? cerrar(false) : abrir())}>
          <span id={valorId} className="fecha">{formatearMes(valor)}</span>
          <Flecha direccion="abajo" />
        </button>
        <button type="button" className="selector-mes__flecha" disabled={fuera(siguiente)}
          aria-label={`Mes siguiente: ${formatearMes(siguiente)}`} onClick={() => elegir(siguiente)}>
          <Flecha direccion="derecha" />
        </button>
      </div>

      {abierto ? (
        <div ref={panel} id={panelId} role="dialog" aria-label={`Elegir ${etiqueta.toLocaleLowerCase('es-MX')}`} className="selector-mes__panel">
          <div className="selector-mes__anio">
            <button type="button" className="selector-mes__flecha" disabled={anioVisible - 1 < minAnio}
              aria-label={`Año anterior: ${anioVisible - 1}`} onClick={() => setAnioVisible((anio) => anio - 1)}>
              <Flecha direccion="izquierda" />
            </button>
            <strong className="fecha" aria-live="polite">{anioVisible}</strong>
            <button type="button" className="selector-mes__flecha" disabled={anioVisible + 1 > maxAnio}
              aria-label={`Año siguiente: ${anioVisible + 1}`} onClick={() => setAnioVisible((anio) => anio + 1)}>
              <Flecha direccion="derecha" />
            </button>
          </div>
          <div className="selector-mes__meses" onKeyDown={moverFoco}>
            {Array.from({ length: 12 }, (_, indice) => {
              const mes = aMesISO(anioVisible, indice);
              return (
                <button key={mes} type="button" className="selector-mes__mes" aria-label={formatearMes(mes)}
                  aria-pressed={mes === valor} aria-current={mes === hoy ? 'date' : undefined} disabled={fuera(mes)}
                  onClick={() => { elegir(mes); cerrar(); }}>
                  {nombreMes(indice, 'short')}
                </button>
              );
            })}
          </div>
          <div className="selector-mes__pie">
            <button type="button" className="boton boton--enlace" disabled={fuera(hoy) || valor === hoy}
              onClick={() => { elegir(hoy); cerrar(); }}>
              Este mes
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
