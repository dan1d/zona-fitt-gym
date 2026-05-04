import Store from 'electron-store';
import type { Usuario } from '@shared/types/models';
import type { SessionStore } from './session';

interface SchemaShape {
  currentUser: Usuario | null;
}

/**
 * SessionStore persistente en `userData/session.json`. Habilita auto-login
 * para el caso desktop single-user. Separado de la impl in-memory para que
 * los tests no dependan de Electron runtime (`app.getPath`).
 */
export class ElectronSessionStore implements SessionStore {
  private readonly store: Store<SchemaShape>;

  constructor() {
    this.store = new Store<SchemaShape>({
      name: 'session',
      defaults: { currentUser: null },
    });
  }

  get(): Usuario | null {
    return this.store.get('currentUser') ?? null;
  }

  set(user: Usuario): void {
    this.store.set('currentUser', user);
  }

  clear(): void {
    this.store.set('currentUser', null);
  }
}
