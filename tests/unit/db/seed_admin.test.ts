import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { verifyPassword } from '../../../src/main/auth/password';
import { runMigrations } from '../../../src/main/db/migrator';

/**
 * Migration 002 siembra el admin inicial. Requisitos:
 * - username = 'admin', rol = 'admin', activo = 1
 * - must_change_password = 1 (obligado a cambiar en primer login)
 * - password_hash válido para 'admin1234' (bcrypt cost 12)
 * - idempotente (re-ejecutar migraciones no duplica)
 */
describe('migration 002 — seed admin', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  it('inserta el usuario admin', () => {
    const row = db
      .prepare(
        'SELECT username, rol, activo, must_change_password FROM usuarios WHERE username = ?',
      )
      .get('admin');
    expect(row).toEqual({
      username: 'admin',
      rol: 'admin',
      activo: 1,
      must_change_password: 1,
    });
  });

  it('el hash del admin verifica contra "admin1234"', async () => {
    const row = db
      .prepare('SELECT password_hash FROM usuarios WHERE username = ?')
      .get('admin') as { password_hash: string };
    await expect(verifyPassword(row.password_hash, 'admin1234')).resolves.toBe(true);
  });

  it('el hash del admin NO verifica contra passwords incorrectas', async () => {
    const row = db
      .prepare('SELECT password_hash FROM usuarios WHERE username = ?')
      .get('admin') as { password_hash: string };
    await expect(verifyPassword(row.password_hash, 'admin')).resolves.toBe(false);
    await expect(verifyPassword(row.password_hash, 'Admin1234')).resolves.toBe(false);
  });

  it('es idempotente: no duplica admin al re-ejecutar', () => {
    runMigrations(db);
    runMigrations(db);
    const row = db
      .prepare('SELECT COUNT(*) as n FROM usuarios WHERE username = ?')
      .get('admin') as { n: number };
    expect(row.n).toBe(1);
  });
});
