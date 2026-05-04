import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { listVencimientos } from '../../../src/main/services/vencimientos.service';
import type { Socio } from '../../../src/shared/types/models';

function fixToday(iso: string): void {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${iso}T12:00:00Z`));
}

function makeSocio(db: Database.Database, dni: string, apellido = 'Test'): Socio {
  return createSocio(db, {
    nombre: 'Foo',
    apellido,
    dni,
    telefono: null,
    email: null,
    fechaNacimiento: null,
    observaciones: null,
  });
}

describe('listVencimientos', () => {
  let db: Database.Database;
  let planMensualId: number;

  beforeEach(() => {
    db = makeTestDb();
    planMensualId = listPlanes(db).find((p) => p.nombre === 'Mensual')!.id;
  });

  afterEach(() => {
    vi.useRealTimers();
    db.close();
  });

  it('marca "vigente" cuando faltan más días que el horizonte', () => {
    fixToday('2026-04-16');
    const socio = makeSocio(db, '30000001');
    createMembresia(db, {
      socioId: socio.id,
      planId: planMensualId,
      fechaInicio: '2026-04-16',
      precioPagado: 15000,
    });
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.estado).toBe('vigente');
    expect(rows[0]?.diasRestantes).toBe(30);
  });

  it('marca "por-vencer" cuando falta <= horizonte', () => {
    fixToday('2026-04-16');
    const socio = makeSocio(db, '30000002');
    // Vence en 5 días: fechaInicio hace 25 días
    createMembresia(db, {
      socioId: socio.id,
      planId: planMensualId,
      fechaInicio: '2026-03-22',
      precioPagado: 15000,
    });
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.estado).toBe('por-vencer');
    expect(rows[0]?.diasRestantes).toBe(5);
  });

  it('marca "vencida" cuando fechaVencimiento < hoy', () => {
    fixToday('2026-04-16');
    const socio = makeSocio(db, '30000003');
    createMembresia(db, {
      socioId: socio.id,
      planId: planMensualId,
      fechaInicio: '2026-02-01',
      precioPagado: 15000,
    });
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.estado).toBe('vencida');
    expect(rows[0]?.diasRestantes).toBeLessThan(0);
  });

  it('ordena por diasRestantes ASC (los más urgentes primero)', () => {
    fixToday('2026-04-16');
    const a = makeSocio(db, '30000101', 'Vigente');
    const b = makeSocio(db, '30000102', 'PorVencer');
    const c = makeSocio(db, '30000103', 'Vencida');
    createMembresia(db, {
      socioId: a.id,
      planId: planMensualId,
      fechaInicio: '2026-04-16',
      precioPagado: 15000,
    }); // vence +30
    createMembresia(db, {
      socioId: b.id,
      planId: planMensualId,
      fechaInicio: '2026-03-22',
      precioPagado: 15000,
    }); // vence +5
    createMembresia(db, {
      socioId: c.id,
      planId: planMensualId,
      fechaInicio: '2026-02-01',
      precioPagado: 15000,
    }); // vencida

    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows.map((r) => r.socio.apellido)).toEqual(['Vencida', 'PorVencer', 'Vigente']);
  });

  it('excluye socios desactivados', () => {
    fixToday('2026-04-16');
    const socio = makeSocio(db, '30000201');
    createMembresia(db, {
      socioId: socio.id,
      planId: planMensualId,
      fechaInicio: '2026-03-22',
      precioPagado: 15000,
    });
    db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(socio.id);
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(0);
  });

  it('incluye socios sin membresía con estado "vencida" y membresia=null', () => {
    fixToday('2026-04-16');
    makeSocio(db, '30000301', 'SinMembresia');
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.membresia).toBeNull();
    expect(rows[0]?.plan).toBeNull();
    expect(rows[0]?.estado).toBe('vencida');
  });

  it('desempata por apellido cuando diasRestantes son iguales', () => {
    fixToday('2026-04-16');
    const a = makeSocio(db, '30000501', 'Zapata');
    const b = makeSocio(db, '30000502', 'Alvarez');
    // Both have same fechaInicio -> same fechaVencimiento -> same diasRestantes
    createMembresia(db, {
      socioId: a.id,
      planId: planMensualId,
      fechaInicio: '2026-04-16',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: b.id,
      planId: planMensualId,
      fechaInicio: '2026-04-16',
      precioPagado: 15000,
    });
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(2);
    // Same diasRestantes (30), tiebreaker by apellido ASC
    expect(rows[0]?.socio.apellido).toBe('Alvarez');
    expect(rows[1]?.socio.apellido).toBe('Zapata');
  });

  it('toma la membresía más reciente cuando hay varias', () => {
    fixToday('2026-04-16');
    const socio = makeSocio(db, '30000401');
    createMembresia(db, {
      socioId: socio.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: socio.id,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    const rows = listVencimientos(db, { horizonteDias: 7 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.membresia?.fechaInicio).toBe('2026-04-01');
    expect(rows[0]?.estado).toBe('vigente');
  });
});
