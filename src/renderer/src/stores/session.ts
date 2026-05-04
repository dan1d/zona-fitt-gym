import { create } from 'zustand';
import type { Usuario } from '@shared/types/models';

interface SessionState {
  user: Usuario | null;
  hydrated: boolean;
  setUser: (user: Usuario | null) => void;
  setHydrated: (hydrated: boolean) => void;
}

/**
 * Fuente de verdad del renderer para la sesión. Se hidrata al arranque desde
 * `window.api.auth.currentUser()`. Cualquier componente que necesite saber si
 * hay sesión lee de acá — nunca llama al IPC directamente.
 */
export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  hydrated: false,
  setUser: (user) => set({ user }),
  setHydrated: (hydrated) => set({ hydrated }),
}));
