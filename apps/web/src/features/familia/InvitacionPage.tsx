import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../shared/http/client';
import { Alerta, Boton, Logo, Tarjeta } from '../../shared/ui/ui';
import { useAuth } from '../auth/AuthContext';
import { aceptarInvitacion, InvitacionPublica, verInvitacion } from './api';

function etiquetaRol(rol: InvitacionPublica['rol']) {
  return rol === 'EDITOR' ? 'Integrante' : 'Lector';
}

export default function InvitacionPage() {
  const { token = '' } = useParams();
  const { estado, refrescarContexto } = useAuth();
  const nav = useNavigate();
  const [invitacion, setInvitacion] = useState<InvitacionPublica | null>(null);
  const [cargando, setCargando] = useState(true);
  const [aceptando, setAceptando] = useState(false);
  const [noEncontrada, setNoEncontrada] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activa = true;
    setCargando(true);
    setNoEncontrada(false);
    setError(null);
    verInvitacion(token)
      .then((resultado) => { if (activa) setInvitacion(resultado); })
      .catch((fallo: unknown) => {
        if (!activa) return;
        if (fallo instanceof ApiError && fallo.status === 404) setNoEncontrada(true);
        else setError(fallo instanceof Error ? fallo.message : 'Ocurrió un error inesperado');
      })
      .finally(() => { if (activa) setCargando(false); });
    return () => { activa = false; };
  }, [token]);

  const aceptar = async () => {
    setError(null);
    setAceptando(true);
    try {
      const respuesta = await aceptarInvitacion(token);
      await refrescarContexto();
      nav('/familia', { replace: true, state: { avisoFamilia: `Ya eres parte de «${respuesta.familia}»` } });
    } catch (fallo) {
      if (fallo instanceof ApiError && fallo.codigo === 'INVITACION_OTRO_CORREO') {
        setError('Esta invitación es para otro correo. Cierra sesión e inicia con el correo invitado');
      } else if (fallo instanceof ApiError && fallo.codigo === 'INVITACION_EXPIRADA') {
        setInvitacion((actual) => actual ? { ...actual, estado: 'EXPIRADA' } : actual);
      } else {
        setError(fallo instanceof Error ? fallo.message : 'Ocurrió un error inesperado');
      }
    } finally {
      setAceptando(false);
    }
  };

  const volver = `/invitaciones/${encodeURIComponent(token)}`;

  return (
    <Tarjeta>
      <Logo />
      {cargando ? <p role="status">Cargando invitación…</p> : null}
      {!cargando && noEncontrada ? (
        <>
          <h1>Esta invitación no existe</h1>
          <Link to="/inicio">Ir al inicio</Link>
        </>
      ) : null}
      {!cargando && invitacion?.estado === 'EXPIRADA' ? (
        <>
          <h1>La invitación expiró</h1>
          <Link to="/inicio">Ir al inicio</Link>
        </>
      ) : null}
      {!cargando && invitacion && !['PENDIENTE', 'EXPIRADA'].includes(invitacion.estado) ? (
        <>
          <h1>Esta invitación ya no está vigente</h1>
          <Link to="/inicio">Ir al inicio</Link>
        </>
      ) : null}
      {error ? <Alerta>{error}</Alerta> : null}
      {!cargando && invitacion?.estado === 'PENDIENTE' ? (
        <>
          <h1>Te invitaron a unirte a la familia «{invitacion.familia}» como {etiquetaRol(invitacion.rol)}</h1>
          <p className="subtitulo">Invitación para {invitacion.correoEnmascarado}</p>
          {estado === 'cargando' ? <p role="status">Verificando tu sesión…</p> : null}
          {estado === 'anonimo' ? (
            <div className="invitacion__acciones">
              <Link className="boton boton--primario" to={`/login?volver=${encodeURIComponent(volver)}`}>Iniciar sesión</Link>
              <Link className="boton boton--secundario" to={`/registro?volver=${encodeURIComponent(volver)}`}>Crear cuenta</Link>
            </div>
          ) : null}
          {estado === 'autenticado' ? (
            <Boton type="button" cargando={aceptando} onClick={() => void aceptar()}>Unirme a la familia</Boton>
          ) : null}
        </>
      ) : null}
    </Tarjeta>
  );
}
