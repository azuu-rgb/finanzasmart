import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Campo } from '../../shared/ui/ui';
import { Selector } from '../../shared/ui/Selector';
import { EncabezadoOscuro, NavegacionInferior } from '../../shared/ui/graficos';
import { useAuth } from '../auth/AuthContext';
import { actualizarPerfil, cambiarContrasena, obtenerPerfil } from './api';
import { ContrasenaForm, contrasenaSchema, MONEDAS, PerfilForm, perfilSchema } from './validacion';

function DatosPersonales() {
  const { refrescarContexto } = useAuth();
  const [correo, setCorreo] = useState('');
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<PerfilForm>({ resolver: zodResolver(perfilSchema) });

  useEffect(() => {
    let vivo = true;
    obtenerPerfil()
      .then((p) => { if (!vivo) return; setCorreo(p.correo); reset({ nombres: p.nombres, apellidos: p.apellidos, telefono: p.telefono ?? '', monedaCodigo: p.monedaCodigo }); })
      .catch((e) => { if (vivo) setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'No pudimos cargar tu perfil' }); })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [reset]);

  const guardar = handleSubmit(async (d) => {
    setAviso(null);
    try {
      const p = await actualizarPerfil(d);
      reset({ nombres: p.nombres, apellidos: p.apellidos, telefono: p.telefono ?? '', monedaCodigo: p.monedaCodigo });
      await refrescarContexto();
      setAviso({ tipo: 'exito', texto: 'Perfil actualizado' });
    } catch (e) {
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'Ocurrió un error inesperado' });
    }
  });

  if (cargando) return <section className="panel"><p className="cargando" role="status">Cargando…</p></section>;
  return (
    <section className="panel" aria-labelledby="t-datos">
      <h2 id="t-datos">Mis datos</h2>
      {aviso ? <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta> : null}
      <form onSubmit={guardar} noValidate>
        <Campo etiqueta="Correo electrónico" value={correo} readOnly disabled ayuda="El correo no se puede cambiar." />
        <Campo etiqueta="Nombres" autoComplete="given-name" error={errors.nombres?.message} {...register('nombres')} />
        <Campo etiqueta="Apellidos" autoComplete="family-name" error={errors.apellidos?.message} {...register('apellidos')} />
        <Campo etiqueta="Teléfono" type="tel" autoComplete="tel" inputMode="tel" error={errors.telefono?.message} {...register('telefono')} />
        <Selector id="moneda" etiqueta="Moneda preferida" error={errors.monedaCodigo?.message} {...register('monedaCodigo')}>
          {MONEDAS.map((m) => <option key={m.codigo} value={m.codigo}>{m.nombre}</option>)}
        </Selector>
        <Boton type="submit" cargando={isSubmitting}>Guardar</Boton>
      </form>
    </section>
  );
}

function CambioContrasena() {
  const [aviso, setAviso] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null);
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<ContrasenaForm>({ resolver: zodResolver(contrasenaSchema) });

  const cambiar = handleSubmit(async (d) => {
    setAviso(null);
    try {
      await cambiarContrasena(d.actual, d.nueva);
      reset({ actual: '', nueva: '', confirmar: '' });
      setAviso({ tipo: 'exito', texto: 'Contraseña actualizada. Cerramos tus otras sesiones activas.' });
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'CONTRASENA_ACTUAL_INCORRECTA') { setError('actual', { message: 'La contraseña actual es incorrecta' }, { shouldFocus: true }); return; }
      setAviso({ tipo: 'error', texto: e instanceof Error ? e.message : 'Ocurrió un error inesperado' });
    }
  });

  return (
    <section className="panel" aria-labelledby="t-pass">
      <h2 id="t-pass">Cambiar contraseña</h2>
      {aviso ? <Alerta tipo={aviso.tipo}>{aviso.texto}</Alerta> : null}
      <form onSubmit={cambiar} noValidate>
        <Campo etiqueta="Contraseña actual" type="password" autoComplete="current-password" error={errors.actual?.message} {...register('actual')} />
        <Campo etiqueta="Nueva contraseña" type="password" autoComplete="new-password" error={errors.nueva?.message}
          ayuda="Mínimo 8 caracteres, con mayúscula, minúscula y número." {...register('nueva')} />
        <Campo etiqueta="Confirmar nueva contraseña" type="password" autoComplete="new-password" error={errors.confirmar?.message} {...register('confirmar')} />
        <Boton type="submit" cargando={isSubmitting}>Cambiar contraseña</Boton>
      </form>
    </section>
  );
}

export default function PerfilPage() {
  const { salir } = useAuth();
  const navigate = useNavigate();
  const [saliendo, setSaliendo] = useState(false);
  const cerrarSesion = async () => {
    if (saliendo) return;
    setSaliendo(true);
    await salir();
    navigate('/login', { replace: true });
  };
  return (
    <div className="aplicacion-movil">
      <EncabezadoOscuro titulo="Mi perfil" detalle="Tus datos y preferencias"
        acciones={<Boton className="perfil__salir" variante="secundario" cargando={saliendo} onClick={() => void cerrarSesion()}>Cerrar sesión</Boton>} />
      <main id="contenido-principal" className="aplicacion-movil__contenido">
        <DatosPersonales />
        <CambioContrasena />
      </main>
      <NavegacionInferior />
    </div>
  );
}
