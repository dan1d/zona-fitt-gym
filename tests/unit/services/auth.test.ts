import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb } from '../../helpers/testDb';
import { createAuthService } from '../../../src/main/services/auth.service';
import { InMemorySessionStore } from '../../../src/main/auth/session';
import { AppError } from '../../../src/shared/types/errors';
import { verifyPassword } from '../../../src/main/auth/password';

describe('authService', () => {
  let db: Database.Database;
  let sessionStore: InMemorySessionStore;
  let authService: ReturnType<typeof createAuthService>;

  beforeEach(() => {
    db = makeTestDb();
    sessionStore = new InMemorySessionStore();
    authService = createAuthService({ db, sessionStore });
  });

  afterEach(() => {
    db.close();
  });

  describe('login', () => {
    it('autentica al admin con la password por defecto', async () => {
      const user = await authService.login('admin', 'admin1234');
      expect(user.username).toBe('admin');
      expect(user.rol).toBe('admin');
      expect(user.mustChangePassword).toBe(true);
    });

    it('persiste el user en el sessionStore', async () => {
      await authService.login('admin', 'admin1234');
      expect(sessionStore.get()?.username).toBe('admin');
    });

    it('la respuesta NO incluye el password_hash', async () => {
      const user = await authService.login('admin', 'admin1234');
      expect((user as Record<string, unknown>).passwordHash).toBeUndefined();
      expect((user as Record<string, unknown>).password_hash).toBeUndefined();
    });

    it('rechaza con INVALID_CREDENTIALS si la password es incorrecta', async () => {
      await expect(authService.login('admin', 'wrong')).rejects.toThrow(AppError);
      await expect(authService.login('admin', 'wrong')).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });

    it('rechaza con INVALID_CREDENTIALS si el usuario no existe', async () => {
      // Mismo código para user inexistente — no leak de "usuario existe/no existe"
      await expect(authService.login('fantasma', 'x')).rejects.toMatchObject({
        code: 'INVALID_CREDENTIALS',
      });
    });

    it('rechaza con FORBIDDEN si el usuario está desactivado', async () => {
      db.prepare('UPDATE usuarios SET activo = 0 WHERE username = ?').run('admin');
      await expect(authService.login('admin', 'admin1234')).rejects.toMatchObject({
        code: 'FORBIDDEN',
      });
    });
  });

  describe('logout', () => {
    it('limpia el sessionStore', async () => {
      await authService.login('admin', 'admin1234');
      expect(sessionStore.get()).not.toBeNull();
      authService.logout();
      expect(sessionStore.get()).toBeNull();
    });
  });

  describe('currentUser', () => {
    it('retorna null cuando no hay sesión', () => {
      expect(authService.currentUser()).toBeNull();
    });

    it('retorna el user de la sesión activa', async () => {
      await authService.login('admin', 'admin1234');
      expect(authService.currentUser()?.username).toBe('admin');
    });
  });

  describe('changePassword', () => {
    it('cambia la password y baja must_change_password', async () => {
      const user = await authService.login('admin', 'admin1234');
      await authService.changePassword(user.id, 'admin1234', 'nueva-12345');

      const row = db
        .prepare('SELECT password_hash, must_change_password FROM usuarios WHERE id = ?')
        .get(user.id) as { password_hash: string; must_change_password: number };

      expect(row.must_change_password).toBe(0);
      await expect(verifyPassword(row.password_hash, 'nueva-12345')).resolves.toBe(true);
      await expect(verifyPassword(row.password_hash, 'admin1234')).resolves.toBe(false);
    });

    it('actualiza el sessionStore con mustChangePassword=false', async () => {
      const user = await authService.login('admin', 'admin1234');
      expect(sessionStore.get()?.mustChangePassword).toBe(true);
      await authService.changePassword(user.id, 'admin1234', 'nueva-12345');
      expect(sessionStore.get()?.mustChangePassword).toBe(false);
    });

    it('rechaza con INVALID_CREDENTIALS si la password actual es incorrecta', async () => {
      const user = await authService.login('admin', 'admin1234');
      await expect(
        authService.changePassword(user.id, 'wrong', 'nueva-12345'),
      ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('rechaza con VALIDATION si la nueva password es muy corta (<8)', async () => {
      const user = await authService.login('admin', 'admin1234');
      await expect(authService.changePassword(user.id, 'admin1234', 'abc')).rejects.toMatchObject({
        code: 'VALIDATION',
      });
    });

    it('rechaza con NOT_FOUND si el userId no existe', async () => {
      await expect(authService.changePassword(9999, 'x', 'nueva-12345')).rejects.toMatchObject({
        code: 'NOT_FOUND',
      });
    });
  });
});
