import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../shared/http/client';
import { Alerta, Boton, Campo, Logo, Tarjeta } from '../../../shared/ui/ui';
import { iniciarSesion } from '../api';
import { useAuth } from '../AuthContext';
import { rutaDeRetorno } from '../returnTo';
import { formatearHora } from '../../../shared/format/fechas';
import { LoginForm, loginSchema } from '../validacion';

export default function LoginPage() {
  const { entrar } = useAuth();
  const nav = useNavigate();
  const location = useLocation();
  const aviso = (location.state as { aviso?: string } | null)?.aviso;
  const volver = rutaDeRetorno(new URLSearchParams(location.search).get('volver'));
  const volverQuery = volver !== '/inicio' ? `?volver=${encodeURIComponent(volver)}` : '';
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [verPass, setVerPass] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) });

  const enviar = handleSubmit(async (d) => {
    setError(null); setInfo(null);
    try {
      const s = await iniciarSesion(d.correo, d.password);
      await entrar(s.accessToken);
      nav(volver, { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'CORREO_NO_VERIFICADO') {
        nav(`/verificar${volverQuery}`, { state: { correo: d.correo.trim().toLowerCase(), pendiente: true } }); return;
      }
      if (e instanceof ApiError && e.codigo === 'CUENTA_BLOQUEADA') {
        const hasta = e.extra.bloqueadoHasta ? formatearHora(e.extra.bloqueadoHasta) : null;
        setError(`Cuenta bloqueada temporalmente por demasiados intentos${hasta && hasta !== '—' ? `. Podrás reintentar a las ${hasta}` : ''}.`);
        return;
      }
      setError(e instanceof Error ? e.message : 'Ocurrió un error inesperado');
    }
  });

  return (
    <Tarjeta>
      <Logo />
      <h1>Inicia sesión</h1>
      <p className="subtitulo">Controla tus finanzas personales en un solo lugar.</p>
      {aviso ? <Alerta tipo="info">{aviso}</Alerta> : null}
      {info ? <Alerta tipo="info">{info}</Alerta> : null}
      {error ? <Alerta>{error}</Alerta> : null}
      <form onSubmit={enviar} noValidate>
        <Campo etiqueta="Correo electrónico" type="email" autoComplete="email" inputMode="email" error={errors.correo?.message} {...register('correo')} />
        <Campo etiqueta="Contraseña" type={verPass ? 'text' : 'password'} autoComplete="current-password" error={errors.password?.message}
          derecha={<button type="button" className="ojo" onClick={() => setVerPass((v) => !v)} aria-label={verPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{verPass ? 'Ocultar' : 'Ver'}</button>}
          {...register('password')} />
        <Boton type="submit" cargando={isSubmitting}>Iniciar sesión</Boton>
      </form>
      <p className="enlace-centro"><Boton variante="enlace" onClick={() => { setError(null); setInfo('La recuperación de contraseña estará disponible próximamente.'); }}>¿Olvidaste tu contraseña?</Boton></p>
      <hr className="separador" />
      <p className="enlace-centro">¿Aún no tienes cuenta? <Link to={`/registro${volverQuery}`}>Crear cuenta</Link></p>
    </Tarjeta>
  );
}
