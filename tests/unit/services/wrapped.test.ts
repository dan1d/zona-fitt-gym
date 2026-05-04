import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { getWrappedHighlights } from '../../../src/main/services/wrapped.service';

describe('wrappedService', () => {
  let db: Database.Database;
  let planMensualId: number;

  function crearSocio(dni: string, nombre = 'Test', apellido = 'Pérez') {
    return createSocio(db, {
      nombre,
      apellido,
      dni,
      telefono: null,
      email: null,
      fechaNacimiento: null,
      observaciones: null,
    });
  }

  function insertIngreso(socioId: number, membresiaId: number, fecha: string) {
    db.prepare(
      "INSERT INTO ingresos (socio_id, membresia_id, metodo, fecha_hora) VALUES (?, ?, 'manual', ?)",
    ).run(socioId, membresiaId, `${fecha} 09:00:00`);
  }

  beforeEach(() => {
    db = makeTestDb();
    planMensualId = listPlanes(db).find((p) => p.nombre === 'Mensual')!.id;
  });

  afterEach(() => {
    db.close();
  });

  it('devuelve datos básicos con DB vacía', () => {
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.periodo).toBe('2026');
    expect(w.topAsistentesPorMes).toEqual([]);
    expect(w.mejorRacha).toBeNull();
    expect(w.totalIngresos).toBe(0);
    expect(w.totalRevenue).toBe(0);
  });

  it('lista top asistentes ordenados por ingresos DESC', () => {
    const s1 = crearSocio('30000001', 'Juan', 'López');
    const s2 = crearSocio('30000002', 'Ana', 'García');
    const m1 = createMembresia(db, {
      socioId: s1.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    const m2 = createMembresia(db, {
      socioId: s2.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    insertIngreso(s1.id, m1.id, '2026-01-05');
    insertIngreso(s1.id, m1.id, '2026-01-06');
    insertIngreso(s1.id, m1.id, '2026-01-07');
    insertIngreso(s2.id, m2.id, '2026-01-05');
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.topAsistentesPorMes.length).toBe(1);
    const enero = w.topAsistentesPorMes[0]!;
    expect(enero.mes).toBe('2026-01');
    expect(enero.asistentes[0]!.socio.nombre).toBe('Juan');
    expect(enero.asistentes[0]!.ingresos).toBe(3);
  });

  it('calcula mejor racha de días consecutivos', () => {
    const s = crearSocio('30000003', 'María', 'Ruiz');
    const m = createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    insertIngreso(s.id, m.id, '2026-01-10');
    insertIngreso(s.id, m.id, '2026-01-11');
    insertIngreso(s.id, m.id, '2026-01-12');
    insertIngreso(s.id, m.id, '2026-01-14');
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.mejorRacha).not.toBeNull();
    expect(w.mejorRacha!.dias).toBe(3);
    expect(w.mejorRacha!.socio.nombre).toBe('María');
  });

  it('identifica socios que pagaron siempre a tiempo', () => {
    const s = crearSocio('30000004', 'Lucía', 'Paz');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-01-31',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-02',
      precioPagado: 15000,
    });
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.pagaronSiempreATiempo.length).toBe(1);
    expect(w.pagaronSiempreATiempo[0]!.socio.nombre).toBe('Lucía');
  });

  it('identifica recuperados (renovaron después de vencer)', () => {
    const s = crearSocio('30000005', 'Carlos', 'Díaz');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-02-15',
      precioPagado: 15000,
    });
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.recuperados.length).toBe(1);
    expect(w.recuperados[0]!.socio.nombre).toBe('Carlos');
  });

  it('mejorRacha ignora ingresos duplicados del mismo día', () => {
    const s = crearSocio('30000010', 'Pedro', 'Gómez');
    const m = createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    // Two check-ins on the same day should count as one day in the streak
    insertIngreso(s.id, m.id, '2026-01-10');
    db.prepare(
      "INSERT INTO ingresos (socio_id, membresia_id, metodo, fecha_hora) VALUES (?, ?, 'manual', ?)",
    ).run(s.id, m.id, '2026-01-10 14:00:00'); // duplicate same day
    insertIngreso(s.id, m.id, '2026-01-11');
    insertIngreso(s.id, m.id, '2026-01-12');
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.mejorRacha).not.toBeNull();
    expect(w.mejorRacha!.dias).toBe(3); // 10, 11, 12 (duplicate ignored)
  });

  it('mejorRacha retorna null si la mejor racha es de 1 día', () => {
    const s = crearSocio('30000011', 'Solo', 'Uno');
    const m = createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-01-01',
      precioPagado: 15000,
    });
    // Only one day of attendance, no consecutive days
    insertIngreso(s.id, m.id, '2026-01-10');
    insertIngreso(s.id, m.id, '2026-01-15'); // gap of 5 days
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.mejorRacha).toBeNull();
  });

  it('calcula totalIngresos y totalRevenue del año', () => {
    const s = crearSocio('30000006');
    const m = createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 20000,
    });
    insertIngreso(s.id, m.id, '2026-03-05');
    insertIngreso(s.id, m.id, '2026-03-06');
    const w = getWrappedHighlights(db, { anio: 2026 });
    expect(w.totalIngresos).toBe(2);
    expect(w.totalRevenue).toBe(20000);
  });
});
