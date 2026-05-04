import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type { Usuario, UsuarioWithHash } from '@shared/types/models';
import { hashPassword, verifyPassword } from '../auth/password';
import type { SessionStore } from '../auth/session';
import { findUsuarioByUsername, updateUsuarioPassword } from './usuarios.service';

interface AuthServiceDeps {
  db: Database.Database;
  sessionStore: SessionStore;
}

const MIN_PASSWORD_LENGTH = 8;

function toPublic(u: UsuarioWithHash): Usuario {
  // Nunca cruza IPC con el hash. Desestructuramos para garantizarlo.
  const { passwordHash: _hash, ...rest } = u;
  void _hash;
  return rest;
}

export interface AuthService {
  login(username: string, password: string): Promise<Usuario>;
  logout(): void;
  currentUser(): Usuario | null;
  changePassword(userId: number, current: string, next: string): Promise<void>;
}

export function createAuthService({ db, sessionStore }: AuthServiceDeps): AuthService {
  async function login(username: string, password: string): Promise<Usuario> {
    const user = findUsuarioByUsername(db, username);
    // Mismo error para "no existe" y "password incorrecta" — evitamos leak de enumeración.
    if (!user) throw new AppError('INVALID_CREDENTIALS', 'Credenciales inválidas');

    const ok = await verifyPassword(user.passwordHash, password);
    if (!ok) throw new AppError('INVALID_CREDENTIALS', 'Credenciales inválidas');

    // Activo se chequea después de verify para no leakear usuarios desactivados
    // vía timing (mantenemos el costo del bcrypt en ambos caminos).
    if (!user.activo) throw new AppError('FORBIDDEN', 'Usuario desactivado');

    const publicUser = toPublic(user);
    sessionStore.set(publicUser);
    return publicUser;
  }

  function logout(): void {
    sessionStore.clear();
  }

  function currentUser(): Usuario | null {
    return sessionStore.get();
  }

  async function changePassword(userId: number, current: string, next: string): Promise<void> {
    if (next.length < MIN_PASSWORD_LENGTH) {
      throw new AppError(
        'VALIDATION',
        `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`,
      );
    }

    const row = db
      .prepare(
        `SELECT id, username, password_hash, rol, activo, must_change_password, created_at, updated_at
         FROM usuarios WHERE id = ?`,
      )
      .get(userId) as
      | {
          id: number;
          username: string;
          password_hash: string;
          rol: 'admin' | 'recepcionista';
          activo: number;
          must_change_password: number;
          created_at: string;
          updated_at: string;
        }
      | undefined;

    if (!row) throw new AppError('NOT_FOUND', `Usuario ${userId} no existe`);

    const ok = await verifyPassword(row.password_hash, current);
    if (!ok) throw new AppError('INVALID_CREDENTIALS', 'La contraseña actual es incorrecta');

    const newHash = await hashPassword(next);
    updateUsuarioPassword(db, userId, newHash);

    // Refrescar la sesión si corresponde al user actual.
    const active = sessionStore.get();
    if (active?.id === userId) {
      sessionStore.set({ ...active, mustChangePassword: false });
    }
  }

  return { login, logout, currentUser, changePassword };
}
