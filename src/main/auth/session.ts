import type { Usuario } from '@shared/types/models';

/**
 * Store de sesión inyectable. La impl in-memory se usa en tests; la de
 * electron-store persiste en `userData/session.json` para auto-login.
 * Mantenemos la interface acotada a get/set/clear para no acoplar al backing.
 */
export interface SessionStore {
  get(): Usuario | null;
  set(user: Usuario): void;
  clear(): void;
}

export class InMemorySessionStore implements SessionStore {
  private current: Usuario | null = null;

  get(): Usuario | null {
    return this.current;
  }

  set(user: Usuario): void {
    this.current = user;
  }

  clear(): void {
    this.current = null;
  }
}
