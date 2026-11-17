import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Campo } from '../../shared/ui/ui';
import { DialogoResponsivo } from '../../shared/ui/DialogoResponsivo';
import { DialogoConfirmacion } from '../../shared/ui/DialogoConfirmacion';
import { Selector } from '../../shared/ui/Selector';
import { BotonAnadir } from '../../shared/ui/BotonAnadir';
import { AyudaFecha, Fecha } from '../../shared/ui/Fecha';
import { Anillo, BarraProgreso, EncabezadoOscuro, EtiquetaEstadoMeta, NavegacionInferior } from '../../shared/ui/graficos';
import { useAuth } from '../auth/AuthContext';
import {
  Aporte, AporteRegistrado, crearMeta, editarMeta, listarMetas, Meta, obtenerMeta,
  registrarAporte,
} from './api';
import {
  aporteSchema, AporteFormulario, editarMetaSchema, fechaMinimaMeta, hoyMeta,
  EditarMetaFormulario, metaSchema, MetaFormulario,
} from './validacion';

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(monto);
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

function mesesRestantes(fecha: string) {
  const [anio, mes] = fecha.split('-').map(Number);
  const ahora = new Date();
  return Math.max(1, (anio - ahora.getFullYear()) * 12 + mes - (ahora.getMonth() + 1));
}

function FormularioAporte({
  metaId, registrar, alRegistrar, alError,
}: {
  metaId: string;
  registrar: (metaId: string, datos: { monto: number; fechaAporte?: string; nota?: string }) => Promise<AporteRegistrado>;
  alRegistrar: (resultado: AporteRegistrado) => void;
  alError: (error: unknown) => void;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<AporteFormulario>({
    resolver: zodResolver(aporteSchema),
    defaultValues: { monto: '', fechaAporte: hoyMeta(), nota: '' },
  });

  const enviar = handleSubmit(async (datos) => {
    setAviso(null);
    try {
      const resultado = await registrar(metaId, {
        monto: Number(datos.monto),
        fechaAporte: datos.fechaAporte || undefined,
        nota: datos.nota.trim() || undefined,
      });
      alRegistrar(resultado);
    } catch (error) {
      // META_NO_ACTIVA cierra el diálogo y recarga la lista; el resto se muestra aquí, dentro del diálogo.
      if (error instanceof ApiError && error.status === 409 && error.codigo === 'META_NO_ACTIVA') alError(error);
      else setAviso(mensajeError(error));
    }
  });

  return (
    <>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="metas__formulario metas__formulario-aporte" aria-label="Registrar aporte" noValidate onSubmit={enviar}>
        <Campo etiqueta="Monto del aporte" type="number" min="0.01" step="0.01" inputMode="decimal"
          error={errors.monto?.message} {...register('monto')} />
        <Campo etiqueta="Fecha del aporte" type="date" max={hoyMeta()}
          ayuda={<AyudaFecha prefijo="Se registrará el" valor={watch('fechaAporte')} />}
          error={errors.fechaAporte?.message} {...register('fechaAporte')} />
        <Campo etiqueta="Nota (opcional)" maxLength={200} error={errors.nota?.message}
          {...register('nota')} />
        <div className="metas__formulario-acciones">
          <Boton type="submit" cargando={isSubmitting}>Aportar</Boton>
        </div>
      </form>
    </>
  );
}

function FormularioNuevaMeta({
  espacioId, guardar,
}: {
  espacioId: string;
  guardar: (datos: MetaFormulario) => Promise<void>;
}) {
  const {
    register, handleSubmit, reset, setError, clearErrors, watch, formState: { errors, isSubmitting },
  } = useForm<MetaFormulario>({
    resolver: zodResolver(metaSchema),
    defaultValues: { nombre: '', montoObjetivo: '', fechaLimite: '', descripcion: '' },
  });
  const [aviso, setAviso] = useState<string | null>(null);

  const enviar = handleSubmit(async (datos) => {
    clearErrors('nombre');
    setAviso(null);
    try {
      await crearMeta({
        espacioId,
        nombre: datos.nombre.trim(),
        descripcion: datos.descripcion.trim() || undefined,
        montoObjetivo: Number(datos.montoObjetivo),
        fechaLimite: datos.fechaLimite,
      });
      reset();
      await guardar(datos);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.codigo === 'META_DUPLICADA') {
        setError('nombre', { type: 'server', message: 'Ya tienes una meta con ese nombre' }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'MONTO_OBJETIVO_INVALIDO') {
        setError('montoObjetivo', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'FECHA_LIMITE_INVALIDA') {
        setError('fechaLimite', { type: 'server', message: 'La fecha límite debe ser futura' }, { shouldFocus: true });
        return;
      }
      setAviso(mensajeError(error));
    }
  });

  return (
    <section className="panel" aria-labelledby="nueva-meta">
      <h2 id="nueva-meta">Nueva meta</h2>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="metas__formulario" noValidate onSubmit={enviar}>
        <Campo etiqueta="Nombre" maxLength={80} error={errors.nombre?.message} {...register('nombre')} />
        <Campo etiqueta="Objetivo" type="number" min="0.01" step="0.01" inputMode="decimal"
          error={errors.montoObjetivo?.message} {...register('montoObjetivo')} />
        <Campo etiqueta="Fecha límite" type="date" min={fechaMinimaMeta()}
          ayuda={<AyudaFecha prefijo="Vence el" valor={watch('fechaLimite')} />}
          error={errors.fechaLimite?.message} {...register('fechaLimite')} />
        <Campo etiqueta="Descripción (opcional)" maxLength={200} error={errors.descripcion?.message}
          {...register('descripcion')} />
        <div className="metas__formulario-acciones">
          <Boton type="submit" cargando={isSubmitting}>Crear meta</Boton>
        </div>
      </form>
    </section>
  );
}

function FormularioEdicion({
  meta, guardar, cancelar,
}: {
  meta: Meta;
  guardar: (datos: EditarMetaFormulario) => Promise<void>;
  cancelar: () => void;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<EditarMetaFormulario>({
    resolver: zodResolver(editarMetaSchema),
    defaultValues: {
      nombre: meta.nombre,
      montoObjetivo: String(meta.montoObjetivo),
      fechaLimite: meta.fechaLimite ?? '',
    },
  });

  const enviar = handleSubmit(async (datos) => {
    try {
      await guardar(datos);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.codigo === 'META_DUPLICADA') {
        setError('nombre', { type: 'server', message: 'Ya tienes una meta con ese nombre' }, { shouldFocus: true });
      } else if (error instanceof ApiError && error.codigo === 'MONTO_OBJETIVO_INVALIDO') {
        setError('montoObjetivo', { type: 'server', message: error.message }, { shouldFocus: true });
      } else if (error instanceof ApiError && error.codigo === 'FECHA_LIMITE_INVALIDA') {
        setError('fechaLimite', { type: 'server', message: 'La fecha límite debe ser futura' }, { shouldFocus: true });
      } else {
        setAviso(mensajeError(error));
      }
    }
  });

  return (
    <>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="metas__edicion" noValidate onSubmit={enviar}>
        <Campo etiqueta="Nombre" maxLength={80} error={errors.nombre?.message} {...register('nombre')} />
        <Campo etiqueta="Objetivo" type="number" min="0.01" step="0.01" inputMode="decimal" error={errors.montoObjetivo?.message}
          {...register('montoObjetivo')} />
        <Campo etiqueta="Fecha límite" type="date" min={fechaMinimaMeta()} error={errors.fechaLimite?.message}
          ayuda={<AyudaFecha prefijo="Vence el" valor={watch('fechaLimite')} />}
          {...register('fechaLimite')} />
        <div className="metas__formulario-acciones">
          <Boton type="submit" cargando={isSubmitting}>Guardar cambios</Boton>
          <Boton variante="secundario" disabled={isSubmitting} onClick={cancelar}>Cancelar edición</Boton>
        </div>
      </form>
    </>
  );
}

export default function MetasPage() {
  const { contexto } = useAuth();
  const [parametros] = useSearchParams();
  const espacios = contexto?.espacios ?? [];
  const tienePersonalYFamiliar = espacios.some((espacio) => espacio.tipo === 'PERSONAL')
    && espacios.some((espacio) => espacio.tipo === 'FAMILIAR');
  const [espacioId, setEspacioId] = useState(
    () => espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '',
  );
  const [metas, setMetas] = useState<Meta[]>([]);
  const [metaReporteId, setMetaReporteId] = useState('');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito'; texto: string } | null>(null);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [aportandoId, setAportandoId] = useState<string | null>(null);
  const [mostrarNuevaMeta, setMostrarNuevaMeta] = useState(false);
  const [historial, setHistorial] = useState<Record<string, Aporte[]>>({});
  const [mostrarAportes, setMostrarAportes] = useState(false);
  const [metaAportesId, setMetaAportesId] = useState('');
  const [cargandoAportes, setCargandoAportes] = useState(false);
  const [errorAportes, setErrorAportes] = useState<string | null>(null);
  const [felicitacion, setFelicitacion] = useState<{ metaId: string; texto: string } | null>(null);
  const [ocupadoId, setOcupadoId] = useState<string | null>(null);
  const [porCancelar, setPorCancelar] = useState<Meta | null>(null);

  const espacio = useMemo(() => espacios.find((item) => item.id === espacioId), [espacios, espacioId]);
  const moneda = espacio?.moneda ?? metas[0]?.monedaCodigo ?? 'MXN';
  const soloConsulta = espacio?.tipo === 'FAMILIAR' && espacio.rol === 'LECTOR';
  const metasNoCanceladas = metas.filter((meta) => meta.estado !== 'CANCELADA');
  const totalObjetivos = metasNoCanceladas.reduce((suma, meta) => suma + meta.montoObjetivo, 0);
  const totalAhorrado = metasNoCanceladas.reduce((suma, meta) => suma + meta.aportado, 0);

  const cargar = useCallback(async () => {
    if (!espacioId) {
      setMetas([]);
      setCargando(false);
      return;
    }
    setCargando(true);
    setErrorCarga(false);
    setMetas([]);
    try {
      setMetas(await listarMetas(espacioId));
      setAviso(null);
    } catch (error) {
      setErrorCarga(true);
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setCargando(false);
    }
  }, [espacioId]);

  useEffect(() => {
    const espacioSolicitado = parametros.get('espacioId');
    if (espacioSolicitado && espacios.some((item) => item.id === espacioSolicitado)) {
      setEspacioId(espacioSolicitado);
    }
    setMetaReporteId(parametros.get('meta') ?? '');
  }, [parametros, espacios]);

  useEffect(() => { void cargar(); }, [cargar]);

  const alCrear = async () => {
    await cargar();
    setAviso({ tipo: 'exito', texto: 'Meta creada' });
  };

  const actualizar = async (id: string, cambios: Parameters<typeof editarMeta>[1]) => {
    await editarMeta(id, cambios);
    setEditandoId(null);
    await cargar();
  };

  /** Cambia el estado de una meta bloqueando sus botones hasta que termine (evita el doble envío). */
  const cambiarEstado = async (meta: Meta, estado: 'ACTIVA' | 'PAUSADA' | 'CANCELADA') => {
    if (ocupadoId) return;
    setAviso(null);
    setOcupadoId(meta.id);
    try {
      await actualizar(meta.id, { estado });
      if (estado === 'CANCELADA') setAviso({ tipo: 'exito', texto: `Meta «${meta.nombre}» cancelada` });
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setOcupadoId(null);
      if (estado === 'CANCELADA') setPorCancelar(null);
    }
  };

  const recibirAporte = (resultado: AporteRegistrado) => {
    setMetas((actuales) => actuales.map((meta) => meta.id === resultado.meta.id ? resultado.meta : meta));
    setHistorial((actual) => {
      const aportesPrevios = actual[resultado.meta.id];
      if (!aportesPrevios) return actual;
      return {
        ...actual,
        [resultado.meta.id]: [...aportesPrevios, resultado.aporte]
          .sort((a, b) => b.fechaAporte.localeCompare(a.fechaAporte)),
      };
    });
    setAportandoId(null);
    setAviso({ tipo: 'exito', texto: 'Aporte registrado' });
    setFelicitacion(resultado.lograda
      ? { metaId: resultado.meta.id, texto: `¡Felicidades! Lograste tu meta «${resultado.meta.nombre}»` }
      : null);
  };

  const manejarErrorAporte = async (error: unknown) => {
    setFelicitacion(null);
    if (error instanceof ApiError && error.status === 409 && error.codigo === 'META_NO_ACTIVA') {
      await cargar();
      setAviso({ tipo: 'error', texto: 'Solo puedes aportar a metas activas' });
      setAportandoId(null);
      return;
    }
    setAviso({ tipo: 'error', texto: mensajeError(error) });
  };

  const metasConAportes = metaAportesId ? metas.filter((meta) => meta.id === metaAportesId) : metas;

  /** Descarga (una sola vez por meta) los aportes que aún no están en memoria. */
  const cargarAportes = async (ids: string[]) => {
    const faltantes = ids.filter((id) => !historial[id]);
    setErrorAportes(null);
    if (faltantes.length === 0) return;
    setCargandoAportes(true);
    try {
      const detalles = await Promise.all(faltantes.map((id) => obtenerMeta(id)));
      setHistorial((actual) => ({
        ...actual,
        ...Object.fromEntries(detalles.map((detalle) => [
          detalle.id, [...detalle.aportes].sort((x, y) => y.fechaAporte.localeCompare(x.fechaAporte)),
        ])),
      }));
    } catch (error) {
      setErrorAportes(mensajeError(error));
    } finally {
      setCargandoAportes(false);
    }
  };

  const abrirAportes = () => {
    setMostrarAportes(true);
    void cargarAportes(metasConAportes.map((meta) => meta.id));
  };

  const elegirMetaAportes = (id: string) => {
    setMetaAportesId(id);
    void cargarAportes(id ? [id] : metas.map((meta) => meta.id));
  };

  return (
    <div className={`aplicacion-movil${espacioId ? ' aplicacion-movil--con-anadir' : ''}`}>
      <EncabezadoOscuro titulo="Metas" detalle={`${dinero(totalAhorrado, moneda)} de ${dinero(totalObjetivos, moneda)} ahorrados`}>
        <div className="metas__total">
          <BarraProgreso porcentaje={totalObjetivos ? totalAhorrado / totalObjetivos * 100 : 0} etiqueta="Avance total de metas" />
        </div>
      </EncabezadoOscuro>
      <main id="contenido-principal" className="aplicacion-movil__contenido metas">
        <section className="panel barra-herramientas metas__filtros" aria-label="Filtros de metas">
          {tienePersonalYFamiliar ? (
            <Selector id="espacio" etiqueta="Espacio" value={espacioId} onChange={(evento) => {
              setEspacioId(evento.target.value);
              setEditandoId(null);
              setMetaReporteId('');
            }}>
              {espacios.map((item) => <option key={item.id} value={item.id}>{item.tipo === 'PERSONAL' ? 'Personal' : item.familia_nombre}</option>)}
            </Selector>
          ) : null}
          <Selector id="meta-reporte" etiqueta="Meta para el reporte" claseContenedor="metas__selector-reporte"
            value={metaReporteId} onChange={(evento) => setMetaReporteId(evento.target.value)}>
            <option value="">Todas las metas</option>
            {metas.map((meta) => <option key={meta.id} value={meta.id}>{meta.nombre}</option>)}
          </Selector>
          {espacioId ? (
            <div className="barra-anadir">
              <Boton variante="secundario" disabled={cargando || metas.length === 0} onClick={abrirAportes}>Ver aportes</Boton>
              {!soloConsulta ? <BotonAnadir etiqueta="Nueva meta" onClick={() => setMostrarNuevaMeta(true)} /> : null}
            </div>
          ) : null}
        </section>

        {aviso ? <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta> : null}
        {soloConsulta ? <Alerta tipo="info">Tu rol solo permite consultar las metas</Alerta> : null}

        <DialogoResponsivo abierto={mostrarAportes} alCerrar={() => setMostrarAportes(false)} titulo="Aportes">
          {mostrarAportes ? (
            <div className="metas__aportes">
              <Selector id="aportes-meta" etiqueta="Meta" value={metaAportesId} onChange={(evento) => elegirMetaAportes(evento.target.value)}>
                <option value="">Todas las metas</option>
                {metas.map((meta) => <option key={meta.id} value={meta.id}>{meta.nombre}</option>)}
              </Selector>
              {cargandoAportes ? <p className="cargando-lista" role="status">Cargando aportes…</p>
                : errorAportes ? (
                  <Alerta>
                    {errorAportes}
                    <Boton variante="secundario" tamano="compacto" className="metas__aportes-reintentar"
                      onClick={() => void cargarAportes(metasConAportes.map((meta) => meta.id))}>Reintentar</Boton>
                  </Alerta>
                ) : metasConAportes.map((meta) => (
                  <section key={meta.id} className="meta__historial" role="region" aria-label={`Historial de aportes de ${meta.nombre}`}>
                    <h3>{meta.nombre}</h3>
                    {(historial[meta.id] ?? []).length === 0
                      ? <p className="muted">Aún no hay aportes</p>
                      : <ul>
                        {(historial[meta.id] ?? []).map((aporte) => (
                          <li key={aporte.id}>
                            <Fecha valor={aporte.fechaAporte} />
                            <span>{dinero(aporte.monto, meta.monedaCodigo || moneda)}</span>
                            {aporte.nota ? <span>{aporte.nota}</span> : null}
                          </li>
                        ))}
                      </ul>}
                  </section>
                ))}
            </div>
          ) : null}
        </DialogoResponsivo>

        {!soloConsulta && espacioId ? (
          <DialogoResponsivo abierto={mostrarNuevaMeta} alCerrar={() => setMostrarNuevaMeta(false)} titulo="Nueva meta">
            {mostrarNuevaMeta ? <FormularioNuevaMeta espacioId={espacioId} guardar={async () => {
              setMostrarNuevaMeta(false);
              await alCrear();
            }} /> : null}
          </DialogoResponsivo>
        ) : null}

        <section className="panel" aria-labelledby="mis-metas">
          <h2 id="mis-metas">Mis metas</h2>
          {cargando ? <p className="cargando-lista" role="status">Cargando metas…</p>
            : errorCarga ? null
              : metas.length === 0 ? <p className="muted">Aún no tienes metas. Crea la primera</p>
              : <ul className="lista lista-metas">
                {metas.map((meta) => {
                  const cerrada = meta.estado === 'LOGRADA' || meta.estado === 'CANCELADA';
                  const porcentaje = Math.max(0, meta.porcentaje);
                  return (
                    <li className="meta" key={meta.id}>
                      {editandoId === meta.id ? (
                        <DialogoResponsivo abierto alCerrar={() => setEditandoId(null)} titulo={`Editar ${meta.nombre}`}>
                          <FormularioEdicion
                            meta={meta}
                            guardar={(datos) => actualizar(meta.id, {
                              nombre: datos.nombre.trim(),
                              montoObjetivo: Number(datos.montoObjetivo),
                              fechaLimite: datos.fechaLimite,
                            })}
                            cancelar={() => setEditandoId(null)}
                          />
                        </DialogoResponsivo>
                      ) : (
                        <>
                          <div className="meta__encabezado">
                            <Link to={`/metas/${meta.id}`} className="meta__detalle-enlace">
                              <h3>{meta.nombre}</h3>
                            </Link>
                            <EtiquetaEstadoMeta estado={meta.estado} />
                          </div>
                          {meta.descripcion ? <p className="muted">{meta.descripcion}</p> : null}
                          <div className="meta-visual">
                            <Anillo porcentaje={porcentaje} />
                            <div>
                              <strong>{dinero(meta.aportado, moneda)} de {dinero(meta.montoObjetivo, moneda)}</strong>
                              <p className="meta__fecha">Fecha límite: <Fecha valor={meta.fechaLimite} vacio="Sin fecha límite" /></p>
                              {meta.fechaLimite ? (
                                <p className="meta__ritmo">
                                  {new Date(`${meta.fechaLimite}T23:59:59`).getTime() < Date.now() && meta.restante > 0
                                    ? `Atrasada · aporta ${dinero(meta.restante, moneda)} más este mes`
                                    : porcentaje >= 80 && meta.restante > 0
                                      ? `Casi lista · faltan ${dinero(meta.restante, moneda)}`
                                      : `Ritmo sugerido: ${dinero(meta.restante / mesesRestantes(meta.fechaLimite), moneda)} al mes`}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <BarraProgreso porcentaje={porcentaje} etiqueta={`Progreso de ${meta.nombre}`}
                            estado={porcentaje >= 100 ? 'exito' : 'normal'} />
                          <div className="meta__progreso">
                            <span>{porcentaje}% completado</span>
                            <span>Te faltan {dinero(meta.restante, moneda)}</span>
                          </div>
                          {felicitacion?.metaId === meta.id && meta.estado === 'LOGRADA'
                            ? <Alerta tipo="exito">{felicitacion.texto}</Alerta>
                            : null}
                          {!soloConsulta && meta.estado === 'ACTIVA' ? (
                            <div className="meta__acciones">
                              <Boton variante="secundario" onClick={() => {
                                setAviso(null);
                                setFelicitacion(null);
                                setAportandoId(aportandoId === meta.id ? null : meta.id);
                              }}>Aportar</Boton>
                            </div>
                          ) : null}
                          {aportandoId === meta.id ? (
                            <DialogoResponsivo abierto alCerrar={() => setAportandoId(null)} titulo={`Aportar a ${meta.nombre}`}>
                            <FormularioAporte
                              metaId={meta.id}
                              registrar={registrarAporte}
                              alRegistrar={recibirAporte}
                              alError={(error) => void manejarErrorAporte(error)}
                            />
                            </DialogoResponsivo>
                          ) : null}
                          {!soloConsulta && !cerrada ? (
                            <div className="meta__acciones">
                              <Boton variante="secundario" disabled={ocupadoId === meta.id} onClick={() => setEditandoId(meta.id)}>Editar</Boton>
                              {meta.estado === 'ACTIVA'
                                ? <Boton variante="secundario" cargando={ocupadoId === meta.id} onClick={() => void cambiarEstado(meta, 'PAUSADA')}>Pausar</Boton>
                                : <Boton variante="secundario" cargando={ocupadoId === meta.id} onClick={() => void cambiarEstado(meta, 'ACTIVA')}>Reanudar</Boton>}
                              <Boton variante="peligro" disabled={ocupadoId === meta.id} onClick={() => setPorCancelar(meta)}>Cancelar meta</Boton>
                            </div>
                          ) : null}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>}
        </section>
        <DialogoConfirmacion abierto={porCancelar !== null} titulo="Cancelar meta" textoConfirmar="Sí, cancelar meta"
          ocupado={porCancelar !== null && ocupadoId === porCancelar.id}
          alConfirmar={() => { if (porCancelar) void cambiarEstado(porCancelar, 'CANCELADA'); }}
          alCancelar={() => setPorCancelar(null)}>
          <p>¿Seguro que quieres cancelar la meta <strong>«{porCancelar?.nombre}»</strong>? Ya no podrás aportarle ni editarla.</p>
        </DialogoConfirmacion>
      </main>
      <NavegacionInferior />
    </div>
  );
}
