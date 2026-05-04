import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createPlanesHandlers } from '../../../src/main/ipc/planes.ipc';

describe('planes IPC handlers', () => {
  let db: Database.Database;
  let handlers: ReturnType<typeof createPlanesHandlers>;

  beforeEach(() => {
    db = makeTestDb();
    handlers = createPlanesHandlers(db);
  });

  afterEach(() => {
    db.close();
  });

  it('list devuelve los 4 planes seed', async () => {
    const res = await handlers['planes:list']({});
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toHaveLength(4);
  });

  it('get devuelve null si no existe', async () => {
    const res = await handlers['planes:get']({ id: 9999 });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBeNull();
  });

  it('create valida nombre obligatorio', async () => {
    const res = await handlers['planes:create']({
      nombre: '',
      duracionDias: 7,
      precio: 100,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VALIDATION');
  });

  it('create crea un plan y lo devuelve', async () => {
    const res = await handlers['planes:create']({
      nombre: 'Diario',
      duracionDias: 1,
      precio: 2000,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.nombre).toBe('Diario');
      expect(res.data.activo).toBe(true);
    }
  });

  it('toggleActive desactiva un plan', async () => {
    const list = await handlers['planes:list']({});
    if (!list.ok) throw new Error('list failed');
    const mensualId = list.data.find((p) => p.nombre === 'Mensual')!.id;
    const res = await handlers['planes:toggleActive']({ id: mensualId });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.activo).toBe(false);
  });

  it('update lanza NOT_FOUND para id inexistente', async () => {
    const res = await handlers['planes:update']({
      id: 9999,
      data: { nombre: 'X', duracionDias: 7, precio: 100 },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('NOT_FOUND');
  });
});
