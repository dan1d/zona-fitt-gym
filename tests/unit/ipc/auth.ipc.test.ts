import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb } from '../../helpers/testDb';
import { createAuthService } from '../../../src/main/services/auth.service';
import { InMemorySessionStore } from '../../../src/main/auth/session';
import { createAuthHandlers } from '../../../src/main/ipc/auth.ipc';

describe('auth ipc handlers', () => {
  let db: Database.Database;
  let handlers: ReturnType<typeof createAuthHandlers>;

  beforeEach(() => {
    db = makeTestDb();
    const authService = createAuthService({
      db,
      sessionStore: new InMemorySessionStore(),
    });
    handlers = createAuthHandlers(authService);
  });

  afterEach(() => {
    db.close();
  });

  describe('auth:login', () => {
    it('devuelve Result.ok con el user sin hash', async () => {
      const res = await handlers['auth:login']({ username: 'admin', password: 'admin1234' });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data.username).toBe('admin');
      expect((res.data as Record<string, unknown>).passwordHash).toBeUndefined();
    });

    it('devuelve Result.fail con INVALID_CREDENTIALS en password incorrecta', async () => {
      const res = await handlers['auth:login']({ username: 'admin', password: 'wrong' });
      expect(res).toMatchObject({ ok: false, code: 'INVALID_CREDENTIALS' });
    });

    it('devuelve Result.fail VALIDATION si falta username', async () => {
      const res = await handlers['auth:login']({ username: '', password: 'x' });
      expect(res).toMatchObject({ ok: false, code: 'VALIDATION' });
    });
  });

  describe('auth:currentUser', () => {
    it('devuelve null antes del login', async () => {
      const res = await handlers['auth:currentUser']();
      expect(res).toEqual({ ok: true, data: null });
    });

    it('devuelve el user actual después del login', async () => {
      await handlers['auth:login']({ username: 'admin', password: 'admin1234' });
      const res = await handlers['auth:currentUser']();
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data?.username).toBe('admin');
    });
  });

  describe('auth:logout', () => {
    it('limpia la sesión', async () => {
      await handlers['auth:login']({ username: 'admin', password: 'admin1234' });
      const res = await handlers['auth:logout']();
      expect(res).toEqual({ ok: true, data: undefined });
      const current = await handlers['auth:currentUser']();
      expect(current).toEqual({ ok: true, data: null });
    });
  });

  describe('auth:changePassword', () => {
    it('cambia la password correctamente', async () => {
      const loginRes = await handlers['auth:login']({ username: 'admin', password: 'admin1234' });
      if (!loginRes.ok) throw new Error('login failed');
      const res = await handlers['auth:changePassword']({
        userId: loginRes.data.id,
        current: 'admin1234',
        next: 'nueva-12345',
      });
      expect(res).toEqual({ ok: true, data: undefined });
    });

    it('rechaza con VALIDATION si la nueva es muy corta', async () => {
      const loginRes = await handlers['auth:login']({ username: 'admin', password: 'admin1234' });
      if (!loginRes.ok) throw new Error('login failed');
      const res = await handlers['auth:changePassword']({
        userId: loginRes.data.id,
        current: 'admin1234',
        next: 'abc',
      });
      expect(res).toMatchObject({ ok: false, code: 'VALIDATION' });
    });
  });
});
