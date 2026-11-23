import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { SoloAutenticados, SoloInvitados } from '../features/auth/components/Rutas';
import { LimiteError } from '../shared/ui/LimiteError';

const LoginPage = lazy(() => import('../features/auth/pages/LoginPage'));
const RegistroPage = lazy(() => import('../features/auth/pages/RegistroPage'));
const VerificarPage = lazy(() => import('../features/auth/pages/VerificarPage'));
const InicioPage = lazy(() => import('../features/auth/pages/InicioPage'));
const PerfilPage = lazy(() => import('../features/perfil/PerfilPage'));
const PresupuestosPage = lazy(() => import('../features/presupuestos/PresupuestosPage'));
const MetasPage = lazy(() => import('../features/metas/MetasPage'));
const MetaDetallePage = lazy(() => import('../features/metas/MetaDetallePage'));
const MetasReportesPage = lazy(() => import('../features/metas/MetasReportesPage'));
const MetasAportesPage = lazy(() => import('../features/metas/MetasAportesPage'));
const FamiliaPage = lazy(() => import('../features/familia/FamiliaPage'));
const ResumenFamiliarPage = lazy(() => import('../features/familia/ResumenFamiliarPage'));
const InvitacionPage = lazy(() => import('../features/familia/InvitacionPage'));
const MovimientosPage = lazy(() => import('../features/movimientos/MovimientosPage'));
const ReportesPage = lazy(() => import('../features/reportes/ReportesPage'));
const AnalisisPage = lazy(() => import('../features/analisis/AnalisisPage'));
const NotificacionesPage = lazy(() => import('../features/notificaciones/NotificacionesPage'));

export default function App() {
  return (
    <LimiteError>
      <Suspense fallback={<main className="pantalla"><p className="cargando" role="status">Cargando…</p></main>}>
        <a className="saltar-contenido" href="#contenido-principal">Saltar al contenido</a>
        <Routes>
          <Route element={<SoloInvitados />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/registro" element={<RegistroPage />} />
            <Route path="/verificar" element={<VerificarPage />} />
          </Route>
          <Route path="/invitaciones/:token" element={<InvitacionPage />} />
          <Route element={<SoloAutenticados />}>
            <Route path="/inicio" element={<InicioPage />} />
            <Route path="/perfil" element={<PerfilPage />} />
            <Route path="/presupuestos" element={<PresupuestosPage />} />
            <Route path="/movimientos" element={<MovimientosPage />} />
            <Route path="/reportes" element={<ReportesPage />} />
            <Route path="/analisis" element={<AnalisisPage />} />
            <Route path="/notificaciones" element={<NotificacionesPage />} />
            <Route path="/metas" element={<MetasPage />} />
            <Route path="/metas/reportes" element={<MetasReportesPage />} />
            <Route path="/metas/aportes" element={<MetasAportesPage />} />
            <Route path="/metas/:id" element={<MetaDetallePage />} />
            <Route path="/familia" element={<FamiliaPage />} />
            <Route path="/familia/:id/resumen" element={<ResumenFamiliarPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Routes>
      </Suspense>
    </LimiteError>
  );
}
