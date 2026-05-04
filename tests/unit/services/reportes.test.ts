import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio, deactivateSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { getReportePeriodo } from '../../../src/main/services/reportes.service';

describe('reportesService', () => {
  let db: Database.Database;
  let planMensualId: number;

  function crearSocio(dni: string, nombre = 'Test') {
    return createSocio(db, {
      nombre,
      apellido: 'Pérez',
      dni,
      telefono: null,
      email: null,
      fechaNacimiento: null,
      observaciones: null,
    });
  }

  beforeEach(() => {
    db = makeTestDb();
    planMensualId = listPlanes(db).find((p) => p.nombre === 'Mensual')!.id;
  });

  afterEach(() => {
    db.close();
  });

  it('devuelve ceros cuando la DB está vacía', () => {
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.altas).toBe(0);
    expect(r.bajas).toBe(0);
    expect(r.revenueTotal).toBe(0);
    expect(r.ingresosTotal).toBe(0);
    expect(r.retenidos).toBe(0);
  });

  it('cuenta altas = socios creados en el período', () => {
    db.prepare("UPDATE socios SET created_at = '2026-04-10' WHERE id = ?").run(
      crearSocio('30000001').id,
    );
    db.prepare("UPDATE socios SET created_at = '2026-03-01' WHERE id = ?").run(
      crearSocio('30000002').id,
    );
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.altas).toBe(1);
  });

  it('cuenta bajas = socios desactivados en el período', () => {
    const s = crearSocio('30000003');
    db.prepare("UPDATE socios SET updated_at = '2026-04-15', activo = 0 WHERE id = ?").run(s.id);
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.bajas).toBe(1);
  });

  it('calcula revenue desglosado por método de pago', () => {
    const s = crearSocio('30000004');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-05',
      precioPagado: 15000,
      metodoPago: 'efectivo',
    });
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-15',
      precioPagado: 20000,
      metodoPago: 'transferencia',
    });
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.revenueTotal).toBe(35000);
    expect(r.revenueEfectivo).toBe(15000);
    expect(r.revenueTransferencia).toBe(20000);
    expect(r.revenueOtro).toBe(0);
  });

  it('cuenta ingresos (entradas) del período', () => {
    const s = crearSocio('30000005');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    const mId = db.prepare('SELECT id FROM membresias WHERE socio_id = ?').get(s.id) as {
      id: number;
    };
    db.prepare(
      "INSERT INTO ingresos (socio_id, membresia_id, metodo, fecha_hora) VALUES (?, ?, 'manual', '2026-04-10 09:00:00')",
    ).run(s.id, mId.id);
    db.prepare(
      "INSERT INTO ingresos (socio_id, membresia_id, metodo, fecha_hora) VALUES (?, ?, 'manual', '2026-04-11 10:00:00')",
    ).run(s.id, mId.id);
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.ingresosTotal).toBe(2);
  });

  it('calcula pagaronATiempo = membresías renovadas antes o en la fecha de vencimiento anterior', () => {
    const s = crearSocio('30000006');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-31',
      precioPagado: 15000,
    });
    const r = getReportePeriodo(db, { desde: '2026-03-01', hasta: '2026-04-30' });
    expect(r.pagaronATiempo).toBeGreaterThanOrEqual(1);
  });

  it('calcula retenidos = socios activos con membresía vigente al final del período', () => {
    const s = crearSocio('30000007');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-15' });
    expect(r.retenidos).toBe(1);
  });

  it('calcula deltas cuando hay período anterior', () => {
    const s = crearSocio('30000008');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-05',
      precioPagado: 10000,
    });
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-05',
      precioPagado: 15000,
    });
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.delta.revenueTotal).not.toBeNull();
  });

  it('delta es null si período anterior tiene 0', () => {
    const r = getReportePeriodo(db, { desde: '2026-04-01', hasta: '2026-04-30' });
    expect(r.delta.revenueTotal).toBeNull();
    expect(r.delta.altas).toBeNull();
  });
});
