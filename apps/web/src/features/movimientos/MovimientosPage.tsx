import { zodResolver } from '@hookform/resolvers/zod';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Campo } from '../../shared/ui/ui';
import { DialogoConfirmacion } from '../../shared/ui/DialogoConfirmacion';
import { DialogoResponsivo } from '../../shared/ui/DialogoResponsivo';
import { Selector } from '../../shared/ui/Selector';
import { SelectorMes } from '../../shared/ui/SelectorMes';
import { BotonAnadir } from '../../shared/ui/BotonAnadir';
import { AyudaFecha, Fecha } from '../../shared/ui/Fecha';
import { EncabezadoOscuro, NavegacionInferior } from '../../shared/ui/graficos';
import { formatearMes, mesISO } from '../../shared/format/fechas';
import { useAuth } from '../auth/AuthContext';
import {
  Categoria, Cuenta, Movimiento, MovimientoCambios, TipoMovimiento,
  crearMovimiento, editarMovimiento, eliminarMovimiento, listarCategorias, listarCuentas, listarMovimientos,
} from './api';
import {
  EditarMovimientoFormulario, MovimientoFormulario, editarMovimientoSchema, hoyISO, movimientoSchema,
} from './validacion';

const LIMITE = 10;

function dinero(monto: number, moneda: string) {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency', currency: moneda, minimumFractionDigits: 0, maximumFractionDigits: 2,
  }).format(monto);
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

/** Último día del mes ISO ("2026-11" → "2026-11-30"). */
function finDeMes(periodo: string): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const ultimo = new Date(anio, mes, 0).getDate();
  return `${periodo}-${String(ultimo).padStart(2, '0')}`;
}

function FormularioNuevo({
  espacioId, categorias, cuentas, alCrear, cancelar,
}: {
  espacioId: string;
  categorias: Categoria[];
  cuentas: Cuenta[];
  alCrear: () => Promise<void>;
  cancelar: () => void;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const {
    register, handleSubmit, watch, setValue, setError, formState: { errors, isSubmitting },
  } = useForm<MovimientoFormulario>({
    resolver: zodResolver(movimientoSchema),
    defaultValues: {
      tipo: 'GASTO', monto: '', categoriaId: '', cuentaId: cuentas[0]?.id ?? '',
      fechaOperacion: hoyISO(), descripcion: '', notas: '',
    },
  });
  const tipo = watch('tipo');
  const categoriasFiltradas = useMemo(
    () => categorias.filter((categoria) => categoria.tipo === tipo),
    [categorias, tipo],
  );

  useEffect(() => { setValue('categoriaId', ''); }, [tipo, setValue]);

  const enviar = handleSubmit(async (datos) => {
    setAviso(null);
    try {
      await crearMovimiento({
        espacioId,
        tipo: datos.tipo,
        monto: Number(datos.monto),
        categoriaId: datos.categoriaId,
        cuentaId: datos.cuentaId,
        fechaOperacion: datos.fechaOperacion,
        descripcion: datos.descripcion.trim() || undefined,
        notas: datos.notas.trim() || undefined,
      });
      await alCrear();
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'MONTO_INVALIDO') {
        setError('monto', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'CATEGORIA_INVALIDA') {
        setError('categoriaId', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'CUENTA_INVALIDA') {
        setError('cuentaId', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      setAviso(mensajeError(error));
    }
  });

  return (
    <>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      {cuentas.length === 0 ? <Alerta>Este espacio no tiene cuentas activas.</Alerta> : null}
      <form className="movimientos__formulario" aria-label="Nuevo movimiento" noValidate onSubmit={enviar}>
        <Selector etiqueta="Tipo" error={errors.tipo?.message} {...register('tipo')}>
          <option value="GASTO">Gasto</option>
          <option value="INGRESO">Ingreso</option>
        </Selector>
        <Campo etiqueta="Monto" type="number" min="0.01" step="0.01" inputMode="decimal"
          error={errors.monto?.message} {...register('monto')} />
        <Selector etiqueta="Categoría" error={errors.categoriaId?.message} {...register('categoriaId')}>
          <option value="">Elige una categoría</option>
          {categoriasFiltradas.map((categoria) => (
            <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
          ))}
        </Selector>
        <Selector etiqueta="Cuenta" error={errors.cuentaId?.message} {...register('cuentaId')}>
          <option value="">Elige una cuenta</option>
          {cuentas.map((cuenta) => (
            <option key={cuenta.id} value={cuenta.id}>{cuenta.nombre}</option>
          ))}
        </Selector>
        <Campo etiqueta="Fecha" type="date" max={hoyISO()}
          ayuda={<AyudaFecha prefijo="Se registrará el" valor={watch('fechaOperacion')} />}
          error={errors.fechaOperacion?.message} {...register('fechaOperacion')} />
        <Campo etiqueta="Descripción (opcional)" maxLength={200} error={errors.descripcion?.message}
          {...register('descripcion')} />
        <Campo etiqueta="Notas (opcional)" maxLength={1000} error={errors.notas?.message}
          {...register('notas')} />
        <div className="movimientos__acciones-formulario">
          <Boton type="submit" cargando={isSubmitting} disabled={cuentas.length === 0}>Guardar movimiento</Boton>
          <Boton variante="secundario" disabled={isSubmitting} onClick={cancelar}>Cancelar</Boton>
        </div>
      </form>
    </>
  );
}

function FormularioEdicion({
  movimiento, categorias, cuentas, alGuardar, cancelar,
}: {
  movimiento: Movimiento;
  categorias: Categoria[];
  cuentas: Cuenta[];
  alGuardar: (cambios: MovimientoCambios) => Promise<void>;
  cancelar: () => void;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } =
    useForm<EditarMovimientoFormulario>({
      resolver: zodResolver(editarMovimientoSchema),
      defaultValues: {
        monto: String(movimiento.monto),
        categoriaId: movimiento.categoriaId ?? '',
        cuentaId: movimiento.cuentaId ?? '',
        fechaOperacion: movimiento.fechaOperacion,
        descripcion: movimiento.descripcion ?? '',
        notas: movimiento.notas ?? '',
      },
    });
  const categoriasFiltradas = useMemo(
    () => categorias.filter((categoria) => categoria.tipo === movimiento.tipo),
    [categorias, movimiento.tipo],
  );

  const enviar = handleSubmit(async (datos) => {
    setAviso(null);
    try {
      await alGuardar({
        version: movimiento.version,
        monto: Number(datos.monto),
        categoriaId: datos.categoriaId,
        cuentaId: datos.cuentaId,
        fechaOperacion: datos.fechaOperacion,
        descripcion: datos.descripcion.trim(),
        notas: datos.notas.trim(),
      });
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'MONTO_INVALIDO') {
        setError('monto', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'CATEGORIA_INVALIDA') {
        setError('categoriaId', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      if (error instanceof ApiError && error.codigo === 'CUENTA_INVALIDA') {
        setError('cuentaId', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      setAviso(mensajeError(error));
    }
  });

  return (
    <>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="movimientos__formulario" aria-label="Editar movimiento" noValidate onSubmit={enviar}>
        <Campo etiqueta="Monto" type="number" min="0.01" step="0.01" inputMode="decimal"
          error={errors.monto?.message} {...register('monto')} />
        <Selector etiqueta="Categoría" error={errors.categoriaId?.message} {...register('categoriaId')}>
          <option value="">Elige una categoría</option>
          {categoriasFiltradas.map((categoria) => (
            <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
          ))}
        </Selector>
        <Selector etiqueta="Cuenta" error={errors.cuentaId?.message} {...register('cuentaId')}>
          <option value="">Elige una cuenta</option>
          {cuentas.map((cuenta) => (
            <option key={cuenta.id} value={cuenta.id}>{cuenta.nombre}</option>
          ))}
        </Selector>
        <Campo etiqueta="Fecha" type="date" max={hoyISO()} error={errors.fechaOperacion?.message}
          {...register('fechaOperacion')} />
        <Campo etiqueta="Descripción (opcional)" maxLength={200} error={errors.descripcion?.message}
          {...register('descripcion')} />
        <Campo etiqueta="Notas (opcional)" maxLength={1000} error={errors.notas?.message}
          {...register('notas')} />
        <div className="movimientos__acciones-formulario">
          <Boton type="submit" cargando={isSubmitting}>Guardar cambios</Boton>
          <Boton variante="secundario" disabled={isSubmitting} onClick={cancelar}>Cancelar edición</Boton>
        </div>
      </form>
    </>
  );
}

export default function MovimientosPage() {
  const { contexto } = useAuth();
  const espacios = contexto?.espacios ?? [];
  const tienePersonalYFamiliar = espacios.some((espacio) => espacio.tipo === 'PERSONAL')
    && espacios.some((espacio) => espacio.tipo === 'FAMILIAR');
  const [espacioId, setEspacioId] = useState(
    () => espacios.find((espacio) => espacio.tipo === 'PERSONAL')?.id ?? espacios[0]?.id ?? '',
  );
  const [periodo, setPeriodo] = useState(() => mesISO());
  const [tipo, setTipo] = useState<'' | TipoMovimiento>('');
  const [categoriaId, setCategoriaId] = useState('');
  const [cuentaId, setCuentaId] = useState('');
  const [pagina, setPagina] = useState(1);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [total, setTotal] = useState(0);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito' | 'info'; texto: string } | null>(null);
  const [mostrarNuevo, setMostrarNuevo] = useState(false);
  const [editando, setEditando] = useState<Movimiento | null>(null);
  const [porEliminar, setPorEliminar] = useState<Movimiento | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const solicitudActual = useRef(0);

  const espacio = useMemo(() => espacios.find((item) => item.id === espacioId), [espacios, espacioId]);
  const moneda = espacio?.moneda ?? 'MXN';
  const esLector = espacio?.tipo === 'FAMILIAR' && espacio.rol === 'LECTOR';
  const desde = `${periodo}-01`;
  const hasta = finDeMes(periodo);
  const totalPaginas = Math.max(1, Math.ceil(total / LIMITE));
  const categoriasFiltradas = useMemo(
    () => (tipo ? categorias.filter((categoria) => categoria.tipo === tipo) : categorias),
    [categorias, tipo],
  );
  const hayFiltros = Boolean(tipo || categoriaId || cuentaId || periodo !== mesISO());

  const cargarCatalogos = useCallback(async () => {
    if (!espacioId) {
      setCategorias([]);
      setCuentas([]);
      return;
    }
    try {
      const [gastos, ingresos, cuentasCargadas] = await Promise.all([
        listarCategorias(espacioId, 'GASTO'),
        listarCategorias(espacioId, 'INGRESO'),
        listarCuentas(espacioId),
      ]);
      setCategorias([...gastos, ...ingresos]);
      setCuentas(cuentasCargadas);
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    }
  }, [espacioId]);

  useEffect(() => { void cargarCatalogos(); }, [cargarCatalogos]);

  const cargar = useCallback(async () => {
    const actual = ++solicitudActual.current;
    if (!espacioId) {
      setMovimientos([]);
      setTotal(0);
      setCargando(false);
      return;
    }
    setCargando(true);
    setErrorCarga(null);
    try {
      const resultado = await listarMovimientos({
        espacioId,
        categoria: categoriaId || undefined,
        tipo: tipo || undefined,
        cuenta: cuentaId || undefined,
        desde,
        hasta,
        pagina,
        limite: LIMITE,
      });
      if (actual !== solicitudActual.current) return;
      setMovimientos(resultado.items);
      setTotal(resultado.total);
    } catch (error) {
      if (actual === solicitudActual.current) {
        setErrorCarga(mensajeError(error));
        setAviso({ tipo: 'error', texto: mensajeError(error) });
      }
    } finally {
      if (actual === solicitudActual.current) setCargando(false);
    }
  }, [espacioId, categoriaId, tipo, cuentaId, desde, hasta, pagina]);

  useEffect(() => { void cargar(); }, [cargar]);

  const puedeEditar = (movimiento: Movimiento) => {
    if (!espacio || esLector) return false;
    if (espacio.tipo === 'PERSONAL' || espacio.rol === 'ADMIN') return true;
    return movimiento.registradoPor === contexto?.usuario.id;
  };

  const limpiarFiltros = () => {
    setTipo('');
    setCategoriaId('');
    setCuentaId('');
    setPeriodo(mesISO());
    setPagina(1);
  };

  const crearCompleto = async () => {
    setMostrarNuevo(false);
    setPagina(1);
    await cargar();
    setAviso({ tipo: 'exito', texto: 'Movimiento registrado' });
  };

  const guardarEdicion = async (cambios: MovimientoCambios) => {
    if (!editando) return;
    try {
      await editarMovimiento(editando.id, cambios);
      setEditando(null);
      await cargar();
      setAviso({ tipo: 'exito', texto: 'Movimiento actualizado' });
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'CONFLICTO_VERSION') {
        setEditando(null);
        await cargar();
        setAviso({ tipo: 'error', texto: 'El movimiento fue modificado por otra persona; actualizamos la lista' });
        return;
      }
      throw error;
    }
  };

  const confirmarEliminar = async () => {
    if (!porEliminar || ocupado) return;
    setOcupado(true);
    try {
      await eliminarMovimiento(porEliminar.id);
      setPorEliminar(null);
      await cargar();
      setAviso({ tipo: 'exito', texto: 'Movimiento eliminado' });
    } catch (error) {
      if (error instanceof ApiError && error.codigo === 'MOVIMIENTO_ELIMINADO') {
        setPorEliminar(null);
        await cargar();
        setAviso({ tipo: 'info', texto: 'El movimiento ya había sido eliminado' });
        return;
      }
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className={`aplicacion-movil${espacioId ? ' aplicacion-movil--con-anadir' : ''}`}>
      <EncabezadoOscuro titulo="Movimientos" detalle={`${total} movimiento${total === 1 ? '' : 's'} · ${formatearMes(periodo)}`} />
      <main id="contenido-principal" className="aplicacion-movil__contenido movimientos">
        <section className="panel barra-herramientas movimientos__filtros" aria-label="Filtros de movimientos">
          {tienePersonalYFamiliar ? (
            <Selector id="espacio" etiqueta="Espacio" value={espacioId} onChange={(evento) => {
              setEspacioId(evento.target.value);
              setCategoriaId('');
              setCuentaId('');
              setTipo('');
              setPagina(1);
              setMostrarNuevo(false);
              setEditando(null);
            }}>
              {espacios.map((item) => (
                <option key={item.id} value={item.id}>{item.tipo === 'PERSONAL' ? 'Personal' : item.familia_nombre}</option>
              ))}
            </Selector>
          ) : null}
          <SelectorMes id="periodo" valor={periodo} alCambiar={(mes) => { setPeriodo(mes); setPagina(1); }} />
          <Selector id="tipo" etiqueta="Tipo" value={tipo} onChange={(evento) => {
            setTipo(evento.target.value as '' | TipoMovimiento);
            setCategoriaId('');
            setPagina(1);
          }}>
            <option value="">Todos</option>
            <option value="GASTO">Gastos</option>
            <option value="INGRESO">Ingresos</option>
          </Selector>
          <Selector id="categoria" etiqueta="Categoría" value={categoriaId} onChange={(evento) => {
            setCategoriaId(evento.target.value);
            setPagina(1);
          }}>
            <option value="">Todas</option>
            {categoriasFiltradas.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>{categoria.nombre}</option>
            ))}
          </Selector>
          <Selector id="cuenta" etiqueta="Cuenta" value={cuentaId} onChange={(evento) => {
            setCuentaId(evento.target.value);
            setPagina(1);
          }}>
            <option value="">Todas</option>
            {cuentas.map((cuenta) => <option key={cuenta.id} value={cuenta.id}>{cuenta.nombre}</option>)}
          </Selector>
          {espacioId ? (
            <div className="barra-anadir">
              <Link className="boton boton--secundario" to={`/reportes?${new URLSearchParams({ espacioId })}`}>Reportes</Link>
              {!esLector ? (
                <BotonAnadir etiqueta="Nuevo movimiento" onClick={() => { setAviso(null); setMostrarNuevo(true); }} />
              ) : null}
            </div>
          ) : null}
        </section>

        {aviso ? (
          <Alerta tipo={aviso.tipo} descartable alCerrar={() => setAviso(null)}
            autoCerrarMs={aviso.tipo === 'exito' ? 5000 : undefined}>{aviso.texto}</Alerta>
        ) : null}
        {esLector ? <Alerta tipo="info">Tu rol solo permite consultar los movimientos</Alerta> : null}

        {!esLector && espacioId ? (
          <DialogoResponsivo abierto={mostrarNuevo} alCerrar={() => setMostrarNuevo(false)} titulo="Nuevo movimiento">
            {mostrarNuevo ? (
              <FormularioNuevo
                espacioId={espacioId}
                categorias={categorias}
                cuentas={cuentas}
                alCrear={crearCompleto}
                cancelar={() => setMostrarNuevo(false)}
              />
            ) : null}
          </DialogoResponsivo>
        ) : null}

        <section className="panel" aria-labelledby="lista-movimientos">
          <div className="movimientos__titulo">
            <h2 id="lista-movimientos">Historial</h2>
            {hayFiltros ? <Boton variante="enlace" onClick={limpiarFiltros}>Limpiar filtros</Boton> : null}
          </div>
          {cargando ? <p className="cargando-lista" role="status">Cargando movimientos…</p>
            : errorCarga ? null
              : movimientos.length === 0 ? (
                <div className="movimientos__vacio">
                  <p className="muted">No hay movimientos con estos filtros.</p>
                  {hayFiltros ? <Boton variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Boton> : null}
                </div>
              ) : (
                <ul className="lista movimientos__lista" aria-label="Movimientos del periodo">
                  {movimientos.map((movimiento) => (
                    <li key={movimiento.id} className="movimiento">
                      <div className="movimiento__principal">
                        <span className={`movimiento__icono movimiento__icono--${movimiento.tipo.toLowerCase()}`} aria-hidden="true">
                          {movimiento.tipo === 'GASTO' ? '−' : '+'}
                        </span>
                        <div className="movimiento__datos">
                          <strong>{movimiento.categoriaNombre ?? 'Sin categoría'}</strong>
                          <span className="movimiento__meta">
                            <Fecha valor={movimiento.fechaOperacion} /> · {movimiento.cuentaNombre}
                            {espacio?.tipo === 'FAMILIAR' && movimiento.integrante ? ` · ${movimiento.integrante}` : ''}
                          </span>
                          {movimiento.descripcion ? <span className="movimiento__descripcion">{movimiento.descripcion}</span> : null}
                        </div>
                        <strong className={`movimiento__monto movimiento__monto--${movimiento.tipo.toLowerCase()}`}>
                          {movimiento.tipo === 'GASTO' ? '−' : '+'}{dinero(movimiento.monto, moneda)}
                        </strong>
                      </div>
                      {puedeEditar(movimiento) ? (
                        <div className="movimiento__acciones">
                          <Boton variante="enlace" onClick={() => { setAviso(null); setEditando(movimiento); }}>Editar</Boton>
                          <Boton variante="enlace" onClick={() => setPorEliminar(movimiento)}>Eliminar</Boton>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
          {!cargando && !errorCarga && total > 0 ? (
            <div className="movimientos__paginacion">
              <Boton variante="secundario" tamano="compacto" disabled={pagina <= 1} onClick={() => setPagina((valor) => Math.max(1, valor - 1))}>Anterior</Boton>
              <span>Página {pagina} de {totalPaginas}</span>
              <Boton variante="secundario" tamano="compacto" disabled={pagina >= totalPaginas} onClick={() => setPagina((valor) => valor + 1)}>Siguiente</Boton>
            </div>
          ) : null}
        </section>

        <DialogoResponsivo abierto={editando !== null} alCerrar={() => setEditando(null)} titulo="Editar movimiento">
          {editando ? (
            <FormularioEdicion
              movimiento={editando}
              categorias={categorias}
              cuentas={cuentas}
              alGuardar={guardarEdicion}
              cancelar={() => setEditando(null)}
            />
          ) : null}
        </DialogoResponsivo>

        <DialogoConfirmacion abierto={porEliminar !== null} titulo="Eliminar movimiento" textoConfirmar="Sí, eliminar"
          ocupado={ocupado} alConfirmar={() => void confirmarEliminar()} alCancelar={() => setPorEliminar(null)}>
          <p>¿Seguro que quieres eliminar el movimiento de <strong>{porEliminar?.categoriaNombre ?? 'esta categoría'}</strong>
            {porEliminar ? ` por ${dinero(porEliminar.monto, moneda)}` : ''}? El saldo de la cuenta se recalculará.</p>
        </DialogoConfirmacion>
      </main>
      <NavegacionInferior />
    </div>
  );
}
