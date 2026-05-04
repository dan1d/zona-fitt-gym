import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { GymAppShell } from './components/GymAppShell';
import { RequireAuth } from './components/RequireAuth';
import { DashboardPage } from './pages/Dashboard';
import { LoginPage } from './pages/Login';
import { ChangePasswordPage } from './pages/ChangePassword';
import { SociosPage } from './pages/Socios';
import { SocioDetallePage } from './pages/SocioDetalle';
import { VencimientosPage } from './pages/Vencimientos';
import { ReportesPage } from './pages/Reportes';
import { DeudoresPage } from './pages/Deudores';
import { EntradaPage } from './pages/Entrada';
import { PlanesPage } from './pages/Planes';
import { SorteosPage } from './pages/Sorteos';
import { WrappedPage } from './pages/Wrapped';
import { AjustesPage } from './pages/Ajustes';

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/cambiar-password"
          element={
            <RequireAuth>
              <ChangePasswordPage />
            </RequireAuth>
          }
        />
        <Route
          path="/*"
          element={
            <RequireAuth>
              <GymAppShell>
                <Routes>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/entrada" element={<EntradaPage />} />
                  <Route path="/socios" element={<SociosPage />} />
                  <Route path="/socios/:id" element={<SocioDetallePage />} />
                  <Route path="/vencimientos" element={<VencimientosPage />} />
                  <Route path="/reportes" element={<ReportesPage />} />
                  <Route path="/deudores" element={<DeudoresPage />} />
                  <Route path="/sorteos" element={<SorteosPage />} />
                  <Route path="/planes" element={<PlanesPage />} />
                  <Route path="/wrapped" element={<WrappedPage />} />
                  <Route path="/ajustes" element={<AjustesPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </GymAppShell>
            </RequireAuth>
          }
        />
      </Routes>
    </HashRouter>
  );
}
