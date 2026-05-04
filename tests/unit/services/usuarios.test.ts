import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb } from '../../helpers/testDb';
import { hashPassword, verifyPassword } from '../../../src/main/auth/password';
import {
  findUsuarioByUsername,
  updateUsuarioPassword,
} from '../../../src/main/services/usuarios.service';
import { AppError } from '../../../src/shared/types/errors';

describe('usuariosService', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  describe('findUsuarioByUsername', () => {
    it('retorna null cuando no existe', () => {
      expect(findUsuarioByUsername(db, 'nope')).toBeNull();
    });

    it('mapea las columnas snake_case de SQLite a camelCase del modelo', () => {
      const u = findUsuarioByUsername(db, 'admin');
      expect(u).not.toBeNull();
      expect(u).toMatchObject({
        username: 'admin',
        rol: 'admin',
        activo: true,
        mustChangePassword: true,
      });
      expect(typeof u?.id).toBe('number');
      expect(typeof u?.passwordHash).toBe('string');
    });

    it('retorna booleans reales, no 0/1 de SQLite', () => {
      const u = findUsuarioByUsername(db, 'admin');
      expect(u?.activo).toBe(true);
      expect(u?.mustChangePassword).toBe(true);
      // @ts-expect-error — verificando que no hay leak de tipo number
      expect(u?.activo !== 1).toBe(true);
    });
  });

  describe('updateUsuarioPassword', () => {
    it('actualiza el hash y baja must_change_password a 0', async () => {
      const nuevoHash = await hashPassword('nueva-pass-segura');
      const admin = findUsuarioByUsername(db, 'admin');
      expect(admin).not.toBeNull();

      updateUsuarioPassword(db, admin!.id, nuevoHash);

      const actualizado = findUsuarioByUsername(db, 'admin');
      expect(actualizado?.mustChangePassword).toBe(false);
      await expect(verifyPassword(actualizado!.passwordHash, 'nueva-pass-segura')).resolves.toBe(
        true,
      );
      await expect(verifyPassword(actualizado!.passwordHash, 'admin1234')).resolves.toBe(false);
    });

    it('refresca updated_at', async () => {
      const before = findUsuarioByUsername(db, 'admin')!;
      await new Promise((r) => setTimeout(r, 1100)); // resolución de segundos en SQLite
      const nuevoHash = await hashPassword('x');
      updateUsuarioPassword(db, before.id, nuevoHash);
      const after = findUsuarioByUsername(db, 'admin')!;
      // El UPDATE usa SQL_NOW = datetime('now', '-3 hours') y el INSERT de seed usa datetime('now'),
      // por lo que la comparación lexicográfica no es confiable entre zonas. Verificamos
      // que el valor cambió efectivamente (no es el mismo que en el seed inicial).
      expect(after.updatedAt).not.toBe(before.updatedAt);
    });

    it('lanza AppError NOT_FOUND si el usuario no existe', async () => {
      const hash = await hashPassword('x');
      expect(() => updateUsuarioPassword(db, 9999, hash)).toThrow(AppError);
      try {
        updateUsuarioPassword(db, 9999, hash);
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('NOT_FOUND');
      }
    });
  });
});
