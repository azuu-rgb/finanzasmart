import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Campo } from '../../shared/ui/ui';
import { DialogoResponsivo } from '../../shared/ui/DialogoResponsivo';
import { BarraProgreso, Dona, EncabezadoOscuro, EtiquetaEstado, NavegacionInferior } from '../../shared/ui/graficos';
import { useAuth } from '../auth/AuthContext';
import {
  editarPresupuesto, listarCategorias, listarPresupuestos, crearPresupuesto,
  Categoria, Presupuesto,
} from './api';
import {
  limiteSchema, presupuestoSchema, PresupuestoFormulario,
} from './validacion';

function mesActual() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
}

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: moneda }).format(monto);
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

function FormularioNuevo({
  categorias, periodo, espacioId, alCrear, cancelar,
}: {
  categorias: Categoria[];
  periodo: string;
  espacioId: string;
  alCrear: () => Promise<void>;
  cancelar: () => void;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const {
    register, handleSubmit, setError, clearErrors, formState: { errors, isSubmitting },
  } = useForm<PresupuestoFormulario>({
    resolver: zodResolver(presupuestoSchema),
    defaultValues: { categoriaId: '', limite: '', umbralAlertaPct: '90' },
  });

  const guardar = handleSubmit(async (datos) => {
    clearErrors('categoriaId');
    setAviso(null);
    try {
      await crearPresupuesto({
        espacioId,
        periodo,
        categoriaId: datos.categoriaId,
        limite: Number(datos.limite),
        umbralAlertaPct: datos.umbralAlertaPct === '' ? 90 : Number(datos.umbralAlertaPct),
      });
      cancelar();
      await alCrear();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.codigo === 'PRESUPUESTO_DUPLICADO') {
        setError('categoriaId', { type: 'server', message: 'Ya existe un presupuesto para esa categoría y mes' }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'LIMITE_INVALIDO') {
        setError('limite', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      setAviso(mensajeError(error));
    }
  });

  return (
    <section className="panel" aria-labelledby="crear-presupuesto">
      <h2 id="crear-presupuesto">Nuevo presupuesto</h2>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="presupuestos__formulario" onSubmit={guardar} noValidate>
        <div className="campo">
          <label htmlFor="categoria">Categoría de gasto</label>
          <select id="categoria" aria-invalid={!!errors.categoriaId} aria-describedby={errors.categoriaId ? 'categoria-error' : undefined} {...register('categoriaId')}>
            <option value="">Elige una categoría</option>
            {categorias.map((categoria) => <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>)}
          </select>
          {errors.categoriaId?.message
            ? <p id="categoria-error" className="campo__error" role="alert">{errors.categoriaId.message}</p>
            : null}
        </div>
        <Campo
          etiqueta="Límite mensual"
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          error={errors.limite?.message}
          {...register('limite')}
        />
        <Campo
          etiqueta="Umbral de alerta (%)"
          type="number"
          min="1"
          max="100"
          step="1"
          inputMode="numeric"
          ayuda="Por defecto, 90 %."
          error={errors.umbralAlertaPct?.message}
          {...register('umbralAlertaPct')}
        />
        <div className="presupuestos__acciones-formulario">
          <Boton type="submit" cargando={isSubmitting}>Guardar</Boton>
          <Boton variante="secundario" disabled={isSubmitting} onClick={cancelar}>Cancelar</Boton>
        </div>
      </form>
    </section>
  );
}

function FormularioEdicion({
  presupuesto, guardar, cancelar,
}: {
  presupuesto: Presupuesto;
  guardar: (limite: number) => Promise<void>;
  cancelar: () => void;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } =
    useForm<{ limite: string }>({
      resolver: zodResolver(limiteSchema),
      defaultValues: { limite: String(presupuesto.limite) },
    });

  const enviar = handleSubmit(async ({ limite }) => {
    setAviso(null);
    try {
      await guardar(Number(limite));
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'LIMITE_INVALIDO') {
        setError('limite', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      setAviso(mensajeError(error));
    }
  });

  return (
    <>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="presupuesto__edicion" noValidate onSubmit={enviar}>
        <Campo
          etiqueta={`Nuevo límite para ${presupuesto.categoriaNombre}`}
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          error={errors.limite?.message}
          {...register('limite')}
        />
        <Boton type="submit" cargando={isSubmitting}>Guardar</Boton>
        <Boton variante="secundario" disabled={isSubmitting} onClick={cancelar}>Cancelar</Boton>
      </form>
    </>
  );
}

export default function PresupuestosPage() {
  const { contexto } = useAuth();
  const espacios = contexto?.espacios ?? [];
  const tienePersonalYFamiliar = espacios.some((espacio) => espacio.tipo === 'PERSONAL')
    && espacios.some((espacio) => espacio.tipo === 'FAMILIAR');
  const [espacioId, setEspacioId] = useState(() => espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '');
  const [periodo, setPeriodo] = useState(mesActual);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const [moneda, setMoneda] = useState('MXN');
  const solicitudActual = useRef(0);

  const espacio = useMemo(() => espacios.find((item) => item.id === espacioId), [espacios, espacioId]);
  const esEditorFamiliar = espacio?.tipo === 'FAMILIAR' && espacio.rol !== 'ADMIN';
  const totalLimites = presupuestos.filter((p) => p.activo).reduce((suma, p) => suma + p.limite, 0);
  const totalGastado = presupuestos.filter((p) => p.activo).reduce((suma, p) => suma + p.gastado, 0);
  const periodoLegible = periodo
    ? new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${periodo}-01T12:00:00Z`))
    : '';

  const cargar = useCallback(async () => {
    // Si el usuario cambia de mes o espacio antes de que llegue la respuesta, solo vale la última solicitud.
    const solicitud = ++solicitudActual.current;
    if (!espacioId) {
      setCategorias([]);
      setPresupuestos([]);
      setCargando(false);
      return;
    }
    setCargando(true);
    try {
      const [categoriasCargadas, presupuestosCargados] = await Promise.all([
        listarCategorias(espacioId, 'GASTO'),
        listarPresupuestos(espacioId, periodo),
      ]);
      if (solicitud !== solicitudActual.current) return;
      setCategorias(categoriasCargadas);
      setPresupuestos(presupuestosCargados);
      if (espacio?.moneda) setMoneda(espacio.moneda);
      setAviso(null);
    } catch (error) {
      if (solicitud === solicitudActual.current) setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      if (solicitud === solicitudActual.current) setCargando(false);
    }
  }, [espacioId, periodo, espacio]);

  useEffect(() => { void cargar(); }, [cargar]);

  const crearCompleto = async () => {
    setMostrarFormulario(false);
    await cargar();
    setAviso({ tipo: 'exito', texto: 'Presupuesto creado' });
  };

  /** Los errores suben al formulario de edición para mostrarse dentro del diálogo. */
  const guardarLimite = async (id: string, limite: number) => {
    setAviso(null);
    await editarPresupuesto(id, { limite });
    setEditandoId(null);
    await cargar();
    setAviso({ tipo: 'exito', texto: 'Presupuesto actualizado' });
  };

  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Presupuestos" detalle={periodoLegible} />
      <main id="contenido-principal" className="aplicacion-movil__contenido presupuestos">
        <section className="panel presupuestos__filtros" aria-label="Filtros de presupuesto">
          {tienePersonalYFamiliar ? (
            <div className="campo">
              <label htmlFor="espacio">Espacio</label>
              <select id="espacio" value={espacioId} onChange={(evento) => {
                setEspacioId(evento.target.value);
                setMostrarFormulario(false);
                setEditandoId(null);
              }}>
                {espacios.map((item) => <option key={item.id} value={item.id}>{item.tipo === 'PERSONAL' ? 'Personal' : item.familia_nombre}</option>)}
              </select>
            </div>
          ) : null}
          <div className="campo">
            <label htmlFor="periodo">Mes</label>
            <input id="periodo" type="month" value={periodo} onChange={(evento) => { if (evento.target.value) setPeriodo(evento.target.value); }} />
          </div>
        </section>

        {aviso ? <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta> : null}

        {esEditorFamiliar ? (
          <Alerta tipo="info">Solo el administrador de la familia puede crear o editar presupuestos</Alerta>
        ) : null}

        {!esEditorFamiliar && !mostrarFormulario ? (
          <div className="presupuestos__nuevo presupuestos__nuevo-fijo">
            <Boton onClick={() => { setAviso(null); setMostrarFormulario(true); }}><span aria-hidden="true">＋</span> Nuevo presupuesto</Boton>
          </div>
        ) : null}

        <DialogoResponsivo abierto={mostrarFormulario && !esEditorFamiliar} alCerrar={() => setMostrarFormulario(false)} titulo="Nuevo presupuesto">
          {mostrarFormulario && !esEditorFamiliar ? (
            <FormularioNuevo
              categorias={categorias}
              periodo={periodo}
              espacioId={espacioId}
              alCrear={crearCompleto}
              cancelar={() => setMostrarFormulario(false)}
            />
          ) : null}
        </DialogoResponsivo>

        <section className="panel" aria-labelledby="resumen-presupuestos">
          <h2 id="resumen-presupuestos">Resumen del mes</h2>
          {cargando ? <p className="cargando-lista" role="status">Cargando resumen…</p>
            : presupuestos.length > 0 ? (
              <div className="presupuesto-resumen">
                <Dona segmentos={presupuestos.filter((p) => p.activo).map((p) => ({ nombre: p.categoriaNombre, valor: p.gastado }))} porcentaje={totalLimites ? totalGastado / totalLimites * 100 : 0} />
                <dl>
                  <div><dt>Gastado</dt><dd>{dinero(totalGastado, moneda)}</dd></div>
                  <div><dt>Presupuesto total</dt><dd>{dinero(totalLimites, moneda)}</dd></div>
                  <div><dt>Disponible</dt><dd>{dinero(Math.max(0, totalLimites - totalGastado), moneda)}</dd></div>
                </dl>
              </div>
            ) : !aviso ? <p className="muted">Aún no tienes presupuestos para este mes</p> : null}
        </section>

        <section className="panel" aria-labelledby="lista-presupuestos">
          <h2 id="lista-presupuestos">Por categoría</h2>
          {cargando ? <p className="cargando-lista" role="status">Cargando presupuestos…</p>
            : aviso?.tipo === 'error' ? null
              : presupuestos.length === 0 ? <p className="muted">Aún no tienes presupuestos para este mes</p>
              : <ul className="lista lista-presupuestos">
                {presupuestos.map((presupuesto) => {
                  const porcentaje = Math.max(0, presupuesto.porcentajeConsumo);
                  const tono = porcentaje >= 100 ? 'error'
                    : porcentaje >= presupuesto.umbralAlertaPct ? 'advertencia' : 'normal';
                  return (
                    <li key={presupuesto.id} className="presupuesto presupuesto-visual">
                      <div className="presupuesto__encabezado">
                        <span className="presupuesto-color" aria-hidden="true" />
                        <div className="presupuesto__titulo">
                          <strong>{presupuesto.categoriaNombre}</strong>
                          <EtiquetaEstado porcentaje={porcentaje} />
                        </div>
                        {editandoId === presupuesto.id
                          ? <DialogoResponsivo abierto alCerrar={() => setEditandoId(null)} titulo={`Editar ${presupuesto.categoriaNombre}`}>
                            <FormularioEdicion
                              presupuesto={presupuesto}
                              guardar={(limite) => guardarLimite(presupuesto.id, limite)}
                              cancelar={() => setEditandoId(null)}
                            />
                          </DialogoResponsivo>
                          : <div className="presupuesto__resumen">
                            <span>{dinero(presupuesto.gastado, moneda)} de {dinero(presupuesto.limite, moneda)}</span>
                            {!esEditorFamiliar
                              ? <Boton variante="enlace" onClick={() => setEditandoId(presupuesto.id)}>Editar límite</Boton>
                              : null}
                          </div>}
                      </div>
                      <BarraProgreso porcentaje={porcentaje} marca={80} etiqueta={`Consumo de ${presupuesto.categoriaNombre}`}
                        estado={tono} className={`presupuesto__barra presupuesto__barra--${tono}`} />
                      <div className="presupuesto__pie">
                        <span>{porcentaje}% consumido</span>
                        <span>Alerta al {presupuesto.umbralAlertaPct}%</span>
                      </div>
                    </li>
                  );
                })}
              </ul>}
        </section>
      </main>
      <NavegacionInferior />
    </div>
  );
}
