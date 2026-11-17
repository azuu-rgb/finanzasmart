import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { registrarAporte, obtenerMeta, MetaDetalle } from './api';
import { Alerta, Boton, Campo } from '../../shared/ui/ui';
import { DialogoResponsivo } from '../../shared/ui/DialogoResponsivo';
import { hoyMeta } from './validacion';
import { Anillo, EncabezadoOscuro, EtiquetaEstadoMeta, LineaAcumulada, NavegacionInferior } from '../../shared/ui/graficos';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda, maximumFractionDigits: 2 }).format(monto);
}

function fechaLegible(fecha: string | null) {
  if (!fecha) return 'Sin fecha límite';
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${fecha}T12:00:00Z`));
}

function mesesHasta(fecha: string) {
  const [anio, mes] = fecha.split('-').map(Number);
  const ahora = new Date();
  return Math.max(1, (anio - ahora.getFullYear()) * 12 + mes - (ahora.getMonth() + 1));
}

export default function MetaDetallePage() {
  const { id = '' } = useParams();
  const [meta, setMeta] = useState<MetaDetalle | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(hoyMeta);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error: boolean } | null>(null);
  const [errorMonto, setErrorMonto] = useState<string | null>(null);
  const [errorFormulario, setErrorFormulario] = useState<string | null>(null);
  const montoRef = useRef<HTMLInputElement>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setMeta(await obtenerMeta(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos cargar el detalle de la meta');
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => { void cargar(); }, [cargar]);

  const datosGrafica = useMemo(() => {
    let acumulado = 0;
    return [...(meta?.aportes ?? [])]
      .sort((a, b) => a.fechaAporte.localeCompare(b.fechaAporte))
      .map((aporte) => {
        acumulado += aporte.monto;
        return { fecha: aporte.fechaAporte.slice(5), acumulado };
      });
  }, [meta]);

  const abrirFormulario = () => {
    setErrorMonto(null);
    setErrorFormulario(null);
    setMostrarFormulario(true);
  };

  const enviarAporte = async (evento: React.FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (guardando) return;
    setErrorFormulario(null);
    const valor = Number(monto);
    if (!monto.trim() || !Number.isFinite(valor) || valor <= 0) {
      setErrorMonto('El monto debe ser mayor a cero');
      montoRef.current?.focus();
      return;
    }
    setErrorMonto(null);
    setGuardando(true);
    setAviso(null);
    try {
      await registrarAporte(id, { monto: valor, fechaAporte: fecha || undefined });
      setMonto('');
      setMostrarFormulario(false);
      setAviso({ texto: 'Aporte registrado', error: false });
      await cargar();
    } catch (e) {
      // El diálogo sigue abierto: el error se muestra dentro de él para que se vea.
      setErrorFormulario(e instanceof Error ? e.message : 'No pudimos registrar el aporte');
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return <div className="aplicacion-movil"><EncabezadoOscuro titulo="Detalle de meta" regreso="/metas" />
      <main id="contenido-principal" className="aplicacion-movil__contenido"><p className="cargando-lista" role="status">Cargando meta…</p></main>
      <NavegacionInferior />
    </div>;
  }
  if (error || !meta) {
    return <div className="aplicacion-movil"><EncabezadoOscuro titulo="Detalle de meta" regreso="/metas" />
      <main id="contenido-principal" className="aplicacion-movil__contenido"><Alerta>{error ?? 'No encontramos esta meta'}</Alerta></main>
      <NavegacionInferior />
    </div>;
  }

  const moneda = meta.monedaCodigo;
  const meses = meta.fechaLimite ? mesesHasta(meta.fechaLimite) : null;
  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo={meta.nombre} regreso="/metas" detalle={fechaLegible(meta.fechaLimite)}>
        <div className="meta-detalle__encabezado">
          <Anillo porcentaje={meta.porcentaje} tamano={84} etiqueta={`Progreso de ${meta.nombre}`} />
          <div>
            <strong>{dinero(meta.aportado, moneda)} de {dinero(meta.montoObjetivo, moneda)}</strong>
            <EtiquetaEstadoMeta estado={meta.estado} />
          </div>
        </div>
      </EncabezadoOscuro>
      <main id="contenido-principal" className="aplicacion-movil__contenido meta-detalle">
        {aviso ? <Alerta tipo={aviso.error ? 'error' : 'exito'}>{aviso.texto}</Alerta> : null}
        <section className="panel" aria-labelledby="avance-meta">
          <h2 id="avance-meta">Avance de la meta</h2>
          <LineaAcumulada aportes={datosGrafica} objetivo={meta.montoObjetivo} />
          <p className="muted">El plan lineal no está disponible porque la API no expone la fecha de creación de la meta.</p>
        </section>
        <div className="meta-detalle__chips">
          <div><span>Faltan</span><strong>{dinero(meta.restante, moneda)}</strong></div>
          {meses !== null ? <div><span>Ritmo sugerido/mes</span><strong>{dinero(meta.restante / meses, moneda)}</strong></div> : null}
        </div>
        <section className="panel" aria-labelledby="ultimos-aportes">
          <h2 id="ultimos-aportes">Últimos aportes</h2>
          {meta.aportes.length === 0 ? <p className="muted">Aún no hay aportes registrados</p> : (
            <ul className="lista meta-detalle__aportes">
              {[...meta.aportes].sort((a, b) => b.fechaAporte.localeCompare(a.fechaAporte)).slice(0, 5).map((aporte) => (
                <li key={aporte.id}>
                  <span className="meta-detalle__avatar" aria-hidden="true">·</span>
                  <span><strong>Integrante no disponible</strong><small>{fechaLegible(aporte.fechaAporte)}</small></span>
                  <strong>+{dinero(aporte.monto, moneda)}</strong>
                </li>
              ))}
            </ul>
          )}
          {meta.aportes.length > 0 && <p className="muted">Los nombres de integrantes no están disponibles en los datos de aportes.</p>}
        </section>
        {meta.estado === 'ACTIVA' ? <div className="meta-detalle__accion">
          <Boton onClick={abrirFormulario}>Registrar aporte</Boton>
        </div> : null}
        <DialogoResponsivo abierto={mostrarFormulario} alCerrar={() => setMostrarFormulario(false)} titulo={`Registrar aporte a ${meta.nombre}`}>
          {mostrarFormulario ? (
            <>
              {errorFormulario ? <Alerta>{errorFormulario}</Alerta> : null}
              <form onSubmit={(evento) => void enviarAporte(evento)} noValidate aria-label="Registrar aporte">
                <Campo ref={montoRef} etiqueta="Monto del aporte" type="number" min="0.01" step="0.01" inputMode="decimal" value={monto}
                  error={errorMonto ?? undefined} onChange={(evento) => setMonto(evento.target.value)} />
                <Campo etiqueta="Fecha del aporte" type="date" max={hoyMeta()} value={fecha}
                  onChange={(evento) => setFecha(evento.target.value)} />
                <Boton type="submit" cargando={guardando}>Guardar aporte</Boton>
              </form>
            </>
          ) : null}
        </DialogoResponsivo>
      </main>
      <NavegacionInferior />
    </div>
  );
}
