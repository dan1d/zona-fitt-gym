import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { dashboardKPIs } from '../../../src/main/services/metricas.service';

function fixToday(iso: string): void {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${iso}T12:00:00Z`));
}

/** Crea un socio con DNI único por índice. */
function mkSocio(db: Database.Database, i: number, apellido = 'Test'): number {
  return createSocio(db, {
    nombre: `N${i}`,
    apellido,
    dni: `30${String(i).padStart(6, '0')}`,
    telefono: null,
    email: null,
    fechaNacimiento: null,
    observaciones: null,
  }).id;
}

describe('metricasService.dashboardKPIs', () => {
  let db: Database.Database;
  let planMensualId: number;
  let planTrimestralId: number;

  beforeEach(() => {
    db = makeTestDb();
    const planes = listPlanes(db);
    planMensualId = planes.find((p) => p.nombre === 'Mensual')!.id;
    planTrimestralId = planes.find((p) => p.nombre === 'Trimestral')!.id;
  });

  afterEach(() => {
    vi.useRealTimers();
    db.close();
  });

  it('devuelve ceros en DB vacía', () => {
    fixToday('2026-04-16');
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.sociosActivos).toBe(0);
    expect(k.sociosNuevosMes).toBe(0);
    expect(k.membresiasVigentes).toBe(0);
    expect(k.vencenEstaSemana).toBe(0);
    expect(k.sociosConDeuda).toBe(0);
    expect(k.ingresosHoy).toBe(0);
    expect(k.revenueMes).toBe(0);
    expect(k.planMasPopular).toBeNull();
    expect(k.tasaRenovacionPct).toBe(0);
  });

  it('cuenta socios activos excluyendo inactivos', () => {
    fixToday('2026-04-16');
    mkSocio(db, 1);
    mkSocio(db, 2);
    const inactivoId = mkSocio(db, 3);
    db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(inactivoId);
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.sociosActivos).toBe(2);
  });

  it('cuenta membresías vigentes (fecha_vencimiento >= hoy) y socios con deuda', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    const b = mkSocio(db, 2);
    const c = mkSocio(db, 3);
    // A: vigente
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-04-10',
      precioPagado: 15000,
    });
    // B: vencida (2026-03-31)
    createMembresia(db, {
      socioId: b,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    // C: sin membresía → es "con deuda" tácita? No — definición: socio activo + membresía vencida. Sin membresía NO cuenta.
    void c;
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.membresiasVigentes).toBe(1);
    expect(k.sociosConDeuda).toBe(1);
  });

  it('vencenEstaSemana cuenta membresías que vencen entre hoy y +7 días inclusive', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    const b = mkSocio(db, 2);
    const c = mkSocio(db, 3);
    // A vence 2026-04-20 (en 4 días) — SI
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-03-21',
      precioPagado: 15000,
    });
    // B vence 2026-04-23 (en 7 días) — SI (inclusive)
    createMembresia(db, {
      socioId: b,
      planId: planMensualId,
      fechaInicio: '2026-03-24',
      precioPagado: 15000,
    });
    // C vence 2026-04-24 (en 8 días) — NO
    createMembresia(db, {
      socioId: c,
      planId: planMensualId,
      fechaInicio: '2026-03-25',
      precioPagado: 15000,
    });
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.vencenEstaSemana).toBe(2);
  });

  it('revenue del mes suma precios de membresías con fecha_inicio en el mes actual', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    const b = mkSocio(db, 2);
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-04-02',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: b,
      planId: planTrimestralId,
      fechaInicio: '2026-04-10',
      precioPagado: 40000,
    });
    // Del mes anterior — NO cuenta en revenueMes
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-03-02',
      precioPagado: 14000,
    });
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.revenueMes).toBe(55000);
    expect(k.revenueMesAnterior).toBe(14000);
    expect(k.revenuePctChange).toBeCloseTo(((55000 - 14000) / 14000) * 100, 1);
  });

  it('revenuePctChange es null cuando revenueMesAnterior es 0', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-04-02',
      precioPagado: 15000,
    });
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.revenueMes).toBe(15000);
    expect(k.revenueMesAnterior).toBe(0);
    expect(k.revenuePctChange).toBeNull();
  });

  it('planMasPopular agrupa por nombre en los últimos 30 días rolling', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    const b = mkSocio(db, 2);
    const c = mkSocio(db, 3);
    // 3 mensuales en rango
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: b,
      planId: planMensualId,
      fechaInicio: '2026-04-05',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: c,
      planId: planMensualId,
      fechaInicio: '2026-03-20',
      precioPagado: 15000,
    });
    // 1 trimestral
    createMembresia(db, {
      socioId: a,
      planId: planTrimestralId,
      fechaInicio: '2026-04-10',
      precioPagado: 40000,
    });
    // Fuera del rango (40 días atrás)
    createMembresia(db, {
      socioId: b,
      planId: planTrimestralId,
      fechaInicio: '2026-03-01',
      precioPagado: 40000,
    });
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.planMasPopular).toEqual({ nombre: 'Mensual', count: 3 });
  });

  it('tasaRenovacionPct: socios que vencieron ≥7 días atrás y renovaron / total vencidas', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    const b = mkSocio(db, 2);
    const c = mkSocio(db, 3);
    // A: venció 2026-03-31, renovó 2026-04-05 (vence 2026-05-05). CUENTA como renovado.
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-04-05',
      precioPagado: 15000,
    });
    // B: venció 2026-03-31, NO renovó (sigue vencido). CUENTA como no-renovado.
    createMembresia(db, {
      socioId: b,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    // C: venció 2026-04-14 (hace 2 días) — NO cuenta (< 7 días, todavía hay chance).
    createMembresia(db, {
      socioId: c,
      planId: planMensualId,
      fechaInicio: '2026-03-15',
      precioPagado: 15000,
    });
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    // A renovó / (A + B) = 1/2 = 50
    expect(k.tasaRenovacionPct).toBe(50);
  });

  it('ingresosHoy y promedio semana usan ?hoy para filtrar', () => {
    fixToday('2026-04-16');
    const a = mkSocio(db, 1);
    createMembresia(db, {
      socioId: a,
      planId: planMensualId,
      fechaInicio: '2026-04-10',
      precioPagado: 15000,
    });
    // Dos ingresos "hoy" via SQL directo con fecha_hora explícita.
    // registrarIngreso usa datetime('now') de SQLite que ignora los fake timers de Vitest.
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-16 12:00:00')`,
    ).run(a);
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'manual', '2026-04-16 13:00:00')`,
    ).run(a);
    // Ingreso "ayer" via SQL directo
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-15 10:00:00')`,
    ).run(a);
    // Ingreso hace 9 días — fuera de la semana
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-07 10:00:00')`,
    ).run(a);

    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.ingresosHoy).toBe(2);
    expect(k.ingresosSemana).toBe(3); // hoy(2) + ayer(1), hace 9d excluido
    expect(k.promedioDiarioSemana).toBeCloseTo(3 / 7, 2);
  });

  it('usa todayARG() cuando no se provee hoy en opts', () => {
    fixToday('2026-04-16');
    const k = dashboardKPIs(db);
    expect(k.sociosActivos).toBe(0);
  });

  it('sociosNuevosMes usa socios.created_at en el mes actual', () => {
    fixToday('2026-04-16');
    mkSocio(db, 1);
    mkSocio(db, 2);
    // Backdate uno para que parezca del mes anterior
    const s3 = mkSocio(db, 3);
    db.prepare(`UPDATE socios SET created_at = '2026-03-10 12:00:00' WHERE id = ?`).run(s3);
    const k = dashboardKPIs(db, { hoy: '2026-04-16' });
    expect(k.sociosNuevosMes).toBe(2);
  });
});
