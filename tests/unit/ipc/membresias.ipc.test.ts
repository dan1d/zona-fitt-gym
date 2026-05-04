import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresiasHandlers } from '../../../src/main/ipc/membresias.ipc';

describe('membresias IPC handlers', () => {
  let db: Database.Database;
  let handlers: ReturnType<typeof createMembresiasHandlers>;
  let socioId: number;
  let planId: number;

  beforeEach(() => {
    db = makeTestDb();
    handlers = createMembresiasHandlers(db);
    const socio = createSocio(db, {
      nombre: 'Ana',
      apellido: 'Pérez',
      dni: '32000001',
      telefono: null,
      email: null,
      fechaNacimiento: null,
      observaciones: null,
    });
    socioId = socio.id;
    planId = listPlanes(db).find((p) => p.nombre === 'Mensual')!.id;
  });

  afterEach(() => {
    db.close();
  });

  it('create valida socioId positivo', async () => {
    const res = await handlers['membresias:create']({
      socioId: -1,
      planId,
      precioPagado: 15000,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VALIDATION');
  });

  it('create crea membresía válida', async () => {
    const res = await handlers['membresias:create']({
      socioId,
      planId,
      fechaInicio: '2026-04-16',
      precioPagado: 15000,
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.fechaVencimiento).toBe('2026-05-16');
  });

  it('create lanza NOT_FOUND para socio inexistente', async () => {
    const res = await handlers['membresias:create']({
      socioId: 9999,
      planId,
      precioPagado: 15000,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('NOT_FOUND');
  });

  it('renovar funciona sin membresía previa', async () => {
    const res = await handlers['membresias:renovar']({
      socioId,
      planId,
      precioPagado: 15000,
    });
    expect(res.ok).toBe(true);
  });

  it('getCurrent devuelve null sin membresía', async () => {
    const res = await handlers['membresias:getCurrent']({ socioId });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toBeNull();
  });

  it('history devuelve array vacío sin membresías', async () => {
    const res = await handlers['membresias:history']({ socioId });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toEqual([]);
  });
});
