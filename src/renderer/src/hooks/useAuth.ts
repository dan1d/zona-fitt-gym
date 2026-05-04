import { useCallback, useEffect } from 'react';
import { useSessionStore } from '../stores/session';

/**
 * Orquestador de auth. Wrapea los IPC calls y sincroniza con el session store.
 * Los componentes de UI no tocan `window.api` directamente — todo pasa por acá.
 */
export function useAuth() {
  const user = useSessionStore((s) => s.user);
  const hydrated = useSessionStore((s) => s.hydrated);
  const setUser = useSessionStore((s) => s.setUser);
  const setHydrated = useSessionStore((s) => s.setHydrated);

  // Hidratación inicial: lee la sesión persistida del main process.
  useEffect(() => {
    if (hydrated) return;
    let cancelled = false;
    void (async () => {
      const res = await window.api.auth.currentUser();
      if (cancelled) return;
      if (res.ok) setUser(res.data);
      setHydrated(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, setUser, setHydrated]);

  const login = useCallback(
    async (username: string, password: string) => {
      const res = await window.api.auth.login({ username, password });
      if (res.ok) setUser(res.data);
      return res;
    },
    [setUser],
  );

  const logout = useCallback(async () => {
    await window.api.auth.logout();
    setUser(null);
  }, [setUser]);

  const changePassword = useCallback(
    async (current: string, next: string) => {
      if (!user) return { ok: false as const, code: 'FORBIDDEN' as const, message: 'Sin sesión' };
      const res = await window.api.auth.changePassword({ userId: user.id, current, next });
      if (res.ok) setUser({ ...user, mustChangePassword: false });
      return res;
    },
    [user, setUser],
  );

  return { user, hydrated, login, logout, changePassword };
}
