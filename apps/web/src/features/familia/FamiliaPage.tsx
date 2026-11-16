import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Campo, Logo, Tarjeta } from '../../shared/ui/ui';
import { useAuth } from '../auth/AuthContext';
import { cancelarInvitacion, crearFamilia, Familia, invitar, obtenerFamilia, RolFamilia } from './api';
import { crearFamiliaSchema, CrearFamiliaFormulario, invitarSchema, InvitarFormulario } from './validacion';

function nombreRol(rol: RolFamilia) {
  return { ADMIN: 'Administrador', EDITOR: 'Integrante', LECTOR: 'Lector' }[rol];
}

function fechaCorta(valor: string) {
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(valor));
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
    <Tarjeta>
      <Logo />
      <h1>Aún no tienes una familia</h1>
      <p className="subtitulo">Crea una familia para compartir la administración de tus finanzas.</p>
      {aviso ? <Alerta>{aviso}</Alerta> : null}
      <form noValidate onSubmit={enviar}>
        <h2>Crear familia</h2>
        <Campo etiqueta="Nombre de la familia" maxLength={80} error={errors.nombre?.message} {...register('nombre')} />
        <Boton type="submit" cargando={isSubmitting}>Crear familia</Boton>
      </form>
    </Tarjeta>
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
        setError('correo', { type: 'server', message: error.message });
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
        <Campo etiqueta="Correo electrónico" type="email" autoComplete="email" inputMode="email"
          error={errors.correo?.message} {...register('correo')} />
        <div className="campo">
          <label htmlFor="rol-invitacion">Rol</label>
          <select id="rol-invitacion" aria-invalid={!!errors.rol} {...register('rol')}>
            <option value="EDITOR">Integrante</option>
            <option value="LECTOR">Lector</option>
          </select>
          {errors.rol?.message ? <p className="campo__error" role="alert">{errors.rol.message}</p> : null}
        </div>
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

  const invitarIntegrante = async (respuesta: Awaited<ReturnType<typeof invitar>>) => {
    if (familiaId) await cargarFamilia(familiaId);
    setAviso(respuesta.correoEnviado === false
      ? { tipo: 'info', texto: 'Creamos la invitación pero no pudimos enviar el correo' }
      : { tipo: 'exito', texto: `Invitación enviada a ${respuesta.correo}. Vence en 7 días` });
  };

  const cancelar = async (invitacionId: string) => {
    if (!familiaId) return;
    setAviso(null);
    try {
      await cancelarInvitacion(familiaId, invitacionId);
      await cargarFamilia(familiaId);
      setAviso({ tipo: 'exito', texto: 'Invitación cancelada' });
    } catch (error) {
      setAviso({ tipo: 'error', texto: mensajeError(error) });
    }
  };

  if (!familiaId) return <FormularioCrearFamilia alCrear={crear} />;

  return (
    <div className="app">
      <header className="barra">
        <Logo />
        <div className="acciones"><Link to="/inicio" className="enlace">Volver al inicio</Link></div>
      </header>
      <main className="contenido familia">
        <h1>{familia?.nombre ?? 'Mi familia'}</h1>
        {aviso ? <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta> : null}
        {codigoFamilia && puedeInvitar ? (
          <section className="panel" aria-label="Código de familia">
            <h2>Código de familia</h2>
            <p className="codigo-familia"><code>{codigoFamilia}</code></p>
          </section>
        ) : null}
        {cargando ? <p className="cargando-lista" role="status">Cargando familia…</p> : null}
        {familia ? (
          <>
            <section className="panel">
              <h2>Integrantes</h2>
              <ul className="lista familia__miembros">
                {listaMiembros.map((miembro) => (
                  <li key={miembro.usuarioId}>
                    <span>{miembro.nombres} {miembro.apellidos}</span>
                    <span className="etiqueta">{nombreRol(miembro.rol)}</span>
                  </li>
                ))}
              </ul>
            </section>
            {puedeInvitar ? (
              <>
                <FormularioInvitar familiaId={familia.id} alInvitar={invitarIntegrante} />
                <section className="panel" aria-labelledby="invitaciones-pendientes">
                  <h2 id="invitaciones-pendientes">Invitaciones pendientes</h2>
                  {familia.invitacionesPendientes.length === 0
                    ? <p className="muted">No hay invitaciones pendientes</p>
                    : <ul className="lista familia__invitaciones">
                      {familia.invitacionesPendientes.map((invitacion) => (
                        <li key={invitacion.id}>
                          <div>
                            <strong>{invitacion.correo}</strong>
                            <span className="familia__detalle">{nombreRol(invitacion.rol)} · Vence el {fechaCorta(invitacion.expiraEn)}</span>
                          </div>
                          <Boton variante="secundario" onClick={() => void cancelar(invitacion.id)}>Cancelar</Boton>
                        </li>
                      ))}
                    </ul>}
                </section>
              </>
            ) : <Alerta tipo="info">Solo el administrador de la familia puede invitar integrantes</Alerta>}
          </>
        ) : null}
      </main>
    </div>
  );
}
