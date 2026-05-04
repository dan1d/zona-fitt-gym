import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { AppError } from '../../../src/shared/types/errors';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import {
  createMembresia,
  getCurrentMembresia,
  renovarMembresia,
} from '../../../src/main/services/membresias.service';

function fixToday(iso: string): void {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${iso}T12:00:00Z`));
}

describe('renovarMembresia', () => {
  let db: Database.Database;
  let socioId: number;
  let planMensualId: number;

  beforeEach(() => {
    db = makeTestDb();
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
    planMensualId = listPlanes(db).find((p) => p.nombre === 'Mensual')!.id;
  });

  afterEach(() => {
    vi.useRealTimers();
    db.close();
  });

  it('renueva sumando días si la membresía actual todavía no venció (paga antes)', () => {
    createMembresia(db, {
      socioId,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    // Membresía actual vence 2026-05-01. Renueva el 2026-04-20 (antes de vencer).
    fixToday('2026-04-20');
    const renovada = renovarMembresia(db, {
      socioId,
      planId: planMensualId,
      precioPagado: 15000,
    });
    // fecha_inicio = max(hoy=2026-04-20, vencimiento=2026-05-01) = 2026-05-01
    expect(renovada.fechaInicio).toBe('2026-05-01');
    expect(renovada.fechaVencimiento).toBe('2026-05-31');
  });

  it('renueva desde hoy si la membresía ya venció (perdió días)', () => {
    createMembresia(db, {
      socioId,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    // Membresía venció 2026-01-31. Renueva el 2026-04-20 (mucho después).
    fixToday('2026-04-20');
    const renovada = renovarMembresia(db, {
      socioId,
      planId: planMensualId,
      precioPagado: 15000,
    });
    expect(renovada.fechaInicio).toBe('2026-04-20');
    expect(renovada.fechaVencimiento).toBe('2026-05-20');
  });

  it('el caso límite — renovar el mismo día del vencimiento suma desde ese día', () => {
    createMembresia(db, {
      socioId,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    // Vence 2026-05-01. Renueva el mismo 2026-05-01.
    fixToday('2026-05-01');
    const renovada = renovarMembresia(db, {
      socioId,
      planId: planMensualId,
      precioPagado: 15000,
    });
    expect(renovada.fechaInicio).toBe('2026-05-01');
    expect(renovada.fechaVencimiento).toBe('2026-05-31');
  });

  it('getCurrentMembresia devuelve la renovada', () => {
    createMembresia(db, {
      socioId,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    fixToday('2026-04-20');
    const renovada = renovarMembresia(db, {
      socioId,
      planId: planMensualId,
      precioPagado: 15000,
    });
    const current = getCurrentMembresia(db, socioId);
    expect(current?.id).toBe(renovada.id);
  });

  it('si el socio nunca tuvo membresía, renovar funciona como create desde hoy', () => {
    fixToday('2026-04-20');
    const m = renovarMembresia(db, {
      socioId,
      planId: planMensualId,
      precioPagado: 15000,
    });
    expect(m.fechaInicio).toBe('2026-04-20');
    expect(m.fechaVencimiento).toBe('2026-05-20');
  });

  it('lanza NOT_FOUND si el socio no existe', () => {
    let caught: unknown = null;
    try {
      renovarMembresia(db, {
        socioId: 9999,
        planId: planMensualId,
        precioPagado: 15000,
      });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(AppError);
    expect((caught as AppError).code).toBe('NOT_FOUND');
  });
});
