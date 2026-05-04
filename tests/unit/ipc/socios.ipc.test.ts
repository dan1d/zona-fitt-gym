import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb } from '../../helpers/testDb';
import { createSociosHandlers } from '../../../src/main/ipc/socios.ipc';

const base = {
  nombre: 'Juan',
  apellido: 'Pérez',
  dni: '12345678',
  telefono: null,
  email: null,
  fechaNacimiento: null,
  observaciones: null,
};

describe('socios ipc handlers', () => {
  let db: Database.Database;
  let handlers: ReturnType<typeof createSociosHandlers>;

  beforeEach(() => {
    db = makeTestDb();
    handlers = createSociosHandlers(db);
  });

  afterEach(() => {
    db.close();
  });

  describe('socios:create', () => {
    it('crea un socio y devuelve Result.ok', async () => {
      const res = await handlers['socios:create'](base);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data.dni).toBe('12345678');
    });

    it('devuelve DUPLICATE_DNI en colisión', async () => {
      await handlers['socios:create'](base);
      const res = await handlers['socios:create'](base);
      expect(res).toMatchObject({ ok: false, code: 'DUPLICATE_DNI' });
    });

    it('devuelve VALIDATION en input inválido', async () => {
      const res = await handlers['socios:create']({ ...base, dni: 'xxx' });
      expect(res).toMatchObject({ ok: false, code: 'VALIDATION' });
    });
  });

  describe('socios:list', () => {
    it('lista socios filtrados por query', async () => {
      await handlers['socios:create'](base);
      await handlers['socios:create']({ ...base, dni: '99999999', apellido: 'García' });
      const res = await handlers['socios:list']({ query: 'García' });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data.length).toBe(1);
    });

    it('acepta sin query', async () => {
      const res = await handlers['socios:list']({});
      expect(res.ok).toBe(true);
    });
  });

  describe('socios:get', () => {
    it('devuelve null si no existe', async () => {
      const res = await handlers['socios:get']({ id: 9999 });
      expect(res).toEqual({ ok: true, data: null });
    });

    it('devuelve el socio', async () => {
      const created = await handlers['socios:create'](base);
      if (!created.ok) throw new Error('create failed');
      const res = await handlers['socios:get']({ id: created.data.id });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data?.dni).toBe('12345678');
    });
  });

  describe('socios:update', () => {
    it('actualiza', async () => {
      const created = await handlers['socios:create'](base);
      if (!created.ok) throw new Error('create failed');
      const res = await handlers['socios:update']({
        id: created.data.id,
        data: { ...base, telefono: '123' },
      });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      expect(res.data.telefono).toBe('123');
    });

    it('NOT_FOUND si no existe', async () => {
      const res = await handlers['socios:update']({ id: 9999, data: base });
      expect(res).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    });
  });

  describe('socios:deactivate', () => {
    it('desactiva', async () => {
      const created = await handlers['socios:create'](base);
      if (!created.ok) throw new Error('create failed');
      const res = await handlers['socios:deactivate']({ id: created.data.id });
      expect(res).toEqual({ ok: true, data: undefined });
    });
  });
});
