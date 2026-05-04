import { Center, Loader } from '@mantine/core';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

interface Props {
  children: React.ReactNode;
}

/**
 * Guard de rutas. Reglas:
 *  - Mientras hidratamos la sesión → loader (evita flashes de /login).
 *  - Sin sesión → redirect a /login.
 *  - Con mustChangePassword → redirect a /cambiar-password (excepto en esa ruta).
 */
export function RequireAuth({ children }: Props) {
  const { user, hydrated } = useAuth();
  const location = useLocation();

  if (!hydrated) {
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (user.mustChangePassword && location.pathname !== '/cambiar-password') {
    return <Navigate to="/cambiar-password" replace />;
  }

  return <>{children}</>;
}
