import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { createIngresosHandlers } from '../../../src/main/ipc/ingresos.ipc';

describe('ingresos IPC handlers', () => {
  let db: Database.Database;
  let handlers: ReturnType<typeof createIngresosHandlers>;
  let socioId: number;
  let planId: number;

  beforeEach(() => {
    db = makeTestDb();
    handlers = createIngresosHandlers(db);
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

  it('checkStatus valida socioId positivo', async () => {
    const res = await handlers['ingresos:checkStatus']({ socioId: -1 });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VALIDATION');
  });

  it('checkStatus devuelve socio=null si no existe', async () => {
    const res = await handlers['ingresos:checkStatus']({ socioId: 9999 });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.socio).toBeNull();
      expect(res.data.estado).toBe('sin-membresia');
    }
  });

  it('registrar falla validación si metodo inválido', async () => {
    const res = await handlers['ingresos:registrar']({ socioId, metodo: 'telepathy' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('VALIDATION');
  });

  it('registrar falla con MEMBRESIA_INACTIVA si no hay membresía', async () => {
    const res = await handlers['ingresos:registrar']({ socioId, metodo: 'dni' });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('MEMBRESIA_INACTIVA');
  });

  it('registrar funciona con membresía vigente', async () => {
    createMembresia(db, {
      socioId,
      planId,
      fechaInicio: new Date().toISOString().slice(0, 10),
      precioPagado: 15000,
    });
    const res = await handlers['ingresos:registrar']({ socioId, metodo: 'dni' });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data.id).toBeGreaterThan(0);
  });

  it('listHoy devuelve array vacío sin ingresos', async () => {
    const res = await handlers['ingresos:listHoy'](undefined);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.data).toEqual([]);
  });
});
