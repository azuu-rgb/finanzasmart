import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../AuthContext';

const Cargando = () => <main id="contenido-principal" className="pantalla"><p className="cargando" role="status">Cargando…</p></main>;

export function SoloAutenticados() {
  const { estado } = useAuth();
  if (estado === 'cargando') return <Cargando />;
  return estado === 'autenticado' ? <Outlet /> : <Navigate to="/login" replace />;
}

export function SoloInvitados() {
  const { estado } = useAuth();
  if (estado === 'cargando') return <Cargando />;
  return estado === 'autenticado' ? <Navigate to="/inicio" replace /> : <Outlet />;
}
