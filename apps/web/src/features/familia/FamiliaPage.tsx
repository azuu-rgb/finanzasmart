import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, Link } from 'react-router-dom';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Campo } from '../../shared/ui/ui';
import { DialogoResponsivo } from '../../shared/ui/DialogoResponsivo';
import { DialogoConfirmacion } from '../../shared/ui/DialogoConfirmacion';
import { Selector } from '../../shared/ui/Selector';
import { BotonAnadir } from '../../shared/ui/BotonAnadir';
import { Fecha } from '../../shared/ui/Fecha';
import { EncabezadoOscuro, NavegacionInferior } from '../../shared/ui/graficos';
import { GraficasFamilia } from './GraficasFamilia';
import { GastosPorIntegrante } from './GastosPorIntegrante';
import { useAuth } from '../auth/AuthContext';
import { cancelarInvitacion, crearFamilia, Familia, invitar, obtenerFamilia, RolFamilia, unirseFamilia } from './api';
import { crearFamiliaSchema, CrearFamiliaFormulario, invitarSchema, InvitarFormulario, unirseSchema, UnirseFormulario } from './validacion';

function nombreRol(rol: RolFamilia) {
  return { ADMIN: 'Administrador', EDITOR: 'Integrante', LECTOR: 'Lector' }[rol];
}

function diasRestantes(valor: string) {
  const diferencia = new Date(valor).getTime() - Date.now();
  return Math.max(0, Math.ceil(diferencia / 86400000));
}

function mensajeError(error: unknown) {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado';
}

function FormularioCrearFamilia({ alCrear }: { alCrear: (familia: { id: string; nombre: string }) => Promise<void> }) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<CrearFamiliaFormulario>({
    resolver: zodResolver(crearFamiliaSchema),
    defaultValues: { nombre: '' },
  });

  const enviar = handleSubmit(async ({ nombre }) => {
    setAviso(null);
    try {
      await alCrear(await crearFamilia(nombre));
    } catch (error) {
      setAviso(mensajeError(error));
    }
  });

  return (
    <section className="panel familia__crear" aria-labelledby="crear-familia">
      <h2 id="crear-familia">Aún no tienes una familia</h2>
      <p className="subtitulo">Crea una familia para compartir la administración de tus finanzas.</p>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form noValidate onSubmit={enviar} aria-label="Crear familia">
        <Campo etiqueta="Nombre de la familia" maxLength={80} error={errors.nombre?.message} {...register('nombre')} />
        <Boton type="submit" cargando={isSubmitting}>Crear familia</Boton>
      </form>
    </section>
  );
}

function FormularioUnirse({ alUnirse }: { alUnirse: (respuesta: Awaited<ReturnType<typeof unirseFamilia>>) => Promise<void> }) {
  const [aviso, setAviso] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<UnirseFormulario>({
    resolver: zodResolver(unirseSchema),
    defaultValues: { codigo: '' },
  });

  const enviar = handleSubmit(async ({ codigo }) => {
    setAviso(null);
    try {
      await alUnirse(await unirseFamilia(codigo));
    } catch (error) {
      setAviso(mensajeError(error));
    }
  });

  return (
    <section className="panel familia__unirse" aria-labelledby="unirse-familia">
      <h2 id="unirse-familia">Unirte a una familia</h2>
      <p className="subtitulo">¿Ya te compartieron un código? Únete como integrante.</p>
      {aviso ? <Alerta descartable alCerrar={() => setAviso(null)}>{aviso}</Alerta> : null}
      <form noValidate onSubmit={enviar} aria-label="Unirse a una familia">
        <Campo etiqueta="Código de familia" placeholder="FAM-XXXX-XXXX" maxLength={16} autoComplete="off"
          error={errors.codigo?.message} {...register('codigo')} />
        <Boton type="submit" cargando={isSubmitting}>Unirme</Boton>
      </form>
    </section>
  );
}

function FormularioInvitar({ familiaId, alInvitar }: {
  familiaId: string;
  alInvitar: (respuesta: Awaited<ReturnType<typeof invitar>>) => Promise<void>;
}) {
  const [aviso, setAviso] = useState<string | null>(null);
  const {
    register, handleSubmit, setError, clearErrors, formState: { errors, isSubmitting },
  } = useForm<InvitarFormulario>({
    resolver: zodResolver(invitarSchema),
    defaultValues: { correo: '', rol: 'EDITOR' },
  });

  const enviar = handleSubmit(async (datos) => {
    setAviso(null);
    clearErrors('correo');
    try {
      await alInvitar(await invitar(familiaId, datos));
    } catch (error) {
      if (error instanceof ApiError && error.status === 409
        && (error.codigo === 'YA_ES_MIEMBRO' || error.codigo === 'INVITACION_PENDIENTE')) {
        setError('correo', { type: 'server', message: error.message }, { shouldFocus: true });
        return;
      }
      setAviso(mensajeError(error));
    }
  });

  return (
    <section className="panel" aria-labelledby="invitar-familiar">
      <h2 id="invitar-familiar">Invitar</h2>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form className="familia__formulario" noValidate onSubmit={enviar}>
        <Campo id="correo-invitacion" etiqueta="Correo electrónico" type="email" autoComplete="email" inputMode="email"
          error={errors.correo?.message} {...register('correo')} />
        <Selector id="rol-invitacion" etiqueta="Rol" error={errors.rol?.message} {...register('rol')}>
          <option value="EDITOR">Integrante</option>
          <option value="LECTOR">Lector</option>
        </Selector>
        <Boton type="submit" cargando={isSubmitting}>Invitar</Boton>
      </form>
    </section>
  );
}

export default function FamiliaPage() {
  const { contexto, refrescarContexto } = useAuth();
  const location = useLocation();
  const espacios = contexto?.espacios ?? [];
  const espacioFamilia = espacios.find((espacio) => espacio.tipo === 'FAMILIAR');
  const familiaIdContexto = espacioFamilia?.familia_id ?? null;
  const [familiaIdCreada, setFamiliaIdCreada] = useState<string | null>(null);
  const familiaId = familiaIdCreada ?? familiaIdContexto;
  const [familia, setFamilia] = useState<Familia | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [mostrarInvitacion, setMostrarInvitacion] = useState(false);
  const [porCancelar, setPorCancelar] = useState<{ id: string; correo: string } | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [cargando, setCargando] = useState(Boolean(familiaId));
  const [aviso, setAviso] = useState<{ tipo: 'error' | 'exito' | 'info'; texto: string } | null>(null);
  const state = location.state as { avisoFamilia?: string } | null;
  const codigoFamilia = espacioFamilia?.codigo_familia;
  const puedeInvitar = familia?.miRol === 'ADMIN';

  const cargarFamilia = async (id: string) => {
    setCargando(true);
    try {
      setFamilia(await obtenerFamilia(id));
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    setAviso(state?.avisoFamilia ? { tipo: 'exito', texto: state.avisoFamilia } : null);
  }, [state?.avisoFamilia]);

  useEffect(() => {
    if (familiaId) void cargarFamilia(familiaId);
    else {
      setFamilia(null);
      setCargando(false);
    }
  }, [familiaId]);

  const listaMiembros = useMemo(() => familia?.miembros ?? [], [familia]);

  const crear = async (nueva: { id: string; nombre: string }) => {
    setAviso(null);
    setFamiliaIdCreada(nueva.id);
    await refrescarContexto();
    await cargarFamilia(nueva.id);
  };

  const unirse = async (respuesta: { familiaId: string; familia: string; rol: RolFamilia }) => {
    setAviso(null);
    setFamiliaIdCreada(respuesta.familiaId);
    await refrescarContexto();
    await cargarFamilia(respuesta.familiaId);
  };

  const invitarIntegrante = async (respuesta: Awaited<ReturnType<typeof invitar>>) => {
    if (familiaId) await cargarFamilia(familiaId);
    setMostrarInvitacion(false);
    setAviso(respuesta.correoEnviado === false
      ? { tipo: 'info', texto: 'Creamos la invitación pero no pudimos enviar el correo' }
      : { tipo: 'exito', texto: `Invitación enviada a ${respuesta.correo}. Vence en 7 días` });
  };

  const cancelar = async () => {
    if (!familiaId || !porCancelar || cancelando) return;
    setAviso(null);
    setCancelando(true);
    try {
      await cancelarInvitacion(familiaId, porCancelar.id);
      setPorCancelar(null);
      await cargarFamilia(familiaId);
      setAviso({ tipo: 'exito', texto: 'Invitación cancelada' });
    } catch (error) {
      setPorCancelar(null);
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    } finally {
      setCancelando(false);
    }
  };

  const copiarCodigo = async () => {
    if (!codigoFamilia) return;
    try {
      await navigator.clipboard.writeText(codigoFamilia);
      setCopiado(true);
      setAviso({ tipo: 'exito', texto: 'Código de familia copiado' });
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      setAviso({ tipo: 'error', texto: 'No pudimos copiar el código. Selecciónalo y cópialo manualmente.' });
    }
  };

  if (!familiaId) return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Familia" detalle="Comparte tus finanzas con quienes más quieres" />
      <main id="contenido-principal" className="aplicacion-movil__contenido">
        <FormularioCrearFamilia alCrear={crear} />
        <FormularioUnirse alUnirse={unirse} />
      </main>
      <NavegacionInferior />
    </div>
  );
  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo={familia?.nombre ?? 'Mi familia'}
        detalle={codigoFamilia && puedeInvitar ? `Código ${codigoFamilia}` : 'Espacio familiar'}>
        {codigoFamilia && puedeInvitar ? <div className="familia__codigo-accion">
          <Boton variante="secundario" onClick={() => void copiarCodigo()}>
            {copiado ? '¡Copiado!' : 'Copiar código'}
          </Boton>
        </div> : null}
      </EncabezadoOscuro>
      <main id="contenido-principal" className="aplicacion-movil__contenido familia">
        {aviso ? (
          <Alerta tipo={aviso.tipo} descartable alCerrar={() => setAviso(null)}
            autoCerrarMs={aviso.tipo === 'exito' ? 5000 : undefined}>{aviso.texto}</Alerta>
        ) : null}
        {cargando ? <p className="cargando-lista" role="status">Cargando familia…</p> : null}
        {familia ? (
          <>
            <section className="panel familia__accesos" aria-labelledby="accesos-familia">
              <h2 id="accesos-familia">Actividad</h2>
              <ul className="lista familia__accesos-lista">
                <li><Link to={`/familia/${familia.id}/resumen`}>Resumen del hogar</Link></li>
                {espacioFamilia ? <li><Link to={`/movimientos?espacioId=${espacioFamilia.id}`}>Movimientos de la familia</Link></li> : null}
              </ul>
            </section>
            <section className="panel" aria-labelledby="gastos-integrante">
              <h2 id="gastos-integrante">Gastos por integrante</h2>
              {espacioFamilia ? <GastosPorIntegrante espacioId={espacioFamilia.id} rol={espacioFamilia.rol} moneda={espacioFamilia.moneda} />
                : <p className="grafico-vacio">Aún no hay gastos por integrante para graficar</p>}
            </section>
            {espacioFamilia ? <GraficasFamilia espacioId={espacioFamilia.id} /> : null}
            <section className="panel familia__integrantes">
              <h2>Integrantes</h2>
              <ul className="lista familia__miembros">
                {listaMiembros.map((miembro) => (
                  <li key={miembro.usuarioId}>
                    <span className="familia__miembro">
                      <span className="familia__avatar" aria-hidden="true">{miembro.nombres.slice(0, 1).toLocaleUpperCase('es-MX')}</span>
                      <span>{miembro.nombres} {miembro.apellidos}</span>
                    </span>
                    <span className={`familia__rol familia__rol--${miembro.rol.toLowerCase()}`}>
                      {nombreRol(miembro.rol)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
            {puedeInvitar ? (
              <div className="familia__invitaciones-columna">
                <BotonAnadir etiqueta="Invitar integrante" className="familia__invitar-cta" onClick={() => setMostrarInvitacion(true)} />
                <DialogoResponsivo abierto={mostrarInvitacion} alCerrar={() => setMostrarInvitacion(false)} titulo="Invitar integrante">
                  {mostrarInvitacion ? <FormularioInvitar familiaId={familia.id} alInvitar={invitarIntegrante} /> : null}
                </DialogoResponsivo>
                <section className="panel" aria-labelledby="invitaciones-pendientes">
                  <h2 id="invitaciones-pendientes">Invitaciones pendientes</h2>
                  {familia.invitacionesPendientes.length === 0
                    ? <p className="muted">No hay invitaciones pendientes</p>
                    : <ul className="lista familia__invitaciones">
                      {familia.invitacionesPendientes.map((invitacion) => (
                        <li key={invitacion.id}>
                          <div>
                            <strong>{invitacion.correo}</strong>
                            <span className="familia__detalle">{nombreRol(invitacion.rol)} · Vence en {diasRestantes(invitacion.expiraEn)} días (<Fecha valor={invitacion.expiraEn} />)</span>
                          </div>
                          <Boton variante="peligro" tamano="compacto" aria-label={`Cancelar invitación de ${invitacion.correo}`}
                            onClick={() => setPorCancelar({ id: invitacion.id, correo: invitacion.correo })}>Cancelar</Boton>
                        </li>
                      ))}
                    </ul>}
                </section>
                <DialogoConfirmacion abierto={porCancelar !== null} titulo="Cancelar invitación" textoConfirmar="Sí, cancelar invitación"
                  ocupado={cancelando} alConfirmar={() => void cancelar()} alCancelar={() => setPorCancelar(null)}>
                  <p>¿Seguro que quieres cancelar la invitación de <strong>{porCancelar?.correo}</strong>? El enlace dejará de funcionar.</p>
                </DialogoConfirmacion>
              </div>
            ) : <Alerta tipo="info">Solo el administrador de la familia puede invitar integrantes</Alerta>}
          </>
        ) : null}
      </main>
      <NavegacionInferior />
    </div>
  );
}
