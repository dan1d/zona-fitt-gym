import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type { Rol, UsuarioWithHash } from '@shared/types/models';
import { SQL_NOW } from '../utils/datetime';

interface UsuarioRow {
  id: number;
  username: string;
  password_hash: string;
  rol: Rol;
  activo: number;
  must_change_password: number;
  created_at: string;
  updated_at: string;
}

function fromRow(row: UsuarioRow): UsuarioWithHash {
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    rol: row.rol,
    activo: row.activo === 1,
    mustChangePassword: row.must_change_password === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function findUsuarioByUsername(
  db: Database.Database,
  username: string,
): UsuarioWithHash | null {
  const row = db
    .prepare(
      `SELECT id, username, password_hash, rol, activo, must_change_password, created_at, updated_at
       FROM usuarios
       WHERE username = ?`,
    )
    .get(username) as UsuarioRow | undefined;
  return row ? fromRow(row) : null;
}

/**
 * Actualiza el hash del usuario y baja el flag must_change_password.
 * Usado por el flujo de primer-login y el de cambio de password voluntario.
 */
export function updateUsuarioPassword(
  db: Database.Database,
  userId: number,
  newHash: string,
): void {
  const res = db
    .prepare(
      `UPDATE usuarios
       SET password_hash = ?,
           must_change_password = 0,
           updated_at = ${SQL_NOW}
       WHERE id = ?`,
    )
    .run(newHash, userId);

  if (res.changes === 0) {
    throw new AppError('NOT_FOUND', `Usuario ${userId} no existe`);
  }
}
