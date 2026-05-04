import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { createVencimientosHandlers } from '../../../src/main/ipc/vencimientos.ipc';

describe('vencimientos IPC handlers', () => {
  let db: Database.Database;
  let handlers: ReturnType<typeof createVencimientosHandlers>;

  beforeEach(() => {
    db = makeTestDb();
    handlers = createVencimientosHandlers(db);
  });

  afterEach(() => {
    db.close();
  });

  it('list usa default horizonteDias=7 cuando no se provee', async () => {
    createSocio(db, {
      nombre: 'Ana',
      apellido: 'Pérez',
      dni: '32000001',
      telefono: null,
      email: null,
      fechaNacimiento: null,
      observaciones: null,
    });
    const res = await handlers['vencimientos:list'](undefined);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toHaveLength(1);
  });

  it('list rechaza horizonteDias negativo', async () => {
    const res = await handlers['vencimientos:list']({ horizonteDias: -1 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VALIDATION');
  });

  it('list acepta horizonteDias=30', async () => {
    const res = await handlers['vencimientos:list']({ horizonteDias: 30 });
    expect(res.ok).toBe(true);
  });
});
