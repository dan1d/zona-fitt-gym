import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { getSocioDetail } from '../../../src/main/services/socioDetail.service';

function fixToday(iso: string): void {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${iso}T12:00:00Z`));
}

function mkSocio(db: Database.Database, i: number): number {
  return createSocio(db, {
    nombre: `N${i}`,
    apellido: `Ap${i}`,
    dni: `30${String(i).padStart(6, '0')}`,
    telefono: null,
    email: null,
    fechaNacimiento: null,
    observaciones: null,
  }).id;
}

describe('socioDetailService.getSocioDetail', () => {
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

  it('devuelve null cuando el socio no existe', () => {
    fixToday('2026-04-16');
    const d = getSocioDetail(db, 99999, { hoy: '2026-04-16' });
    expect(d).toBeNull();
  });

  it('socio sin membresías: estado sin-membresia, totales en cero, socioDesde = created_at', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 1);
    // Backdate created_at
    db.prepare(`UPDATE socios SET created_at = '2026-01-15 10:00:00' WHERE id = ?`).run(id);

    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d).not.toBeNull();
    expect(d!.membresiaActual).toBeNull();
    expect(d!.planActual).toBeNull();
    expect(d!.estado).toBe('sin-membresia');
    expect(d!.diasVencida).toBe(0);
    expect(d!.totalPagado).toBe(0);
    expect(d!.cantidadMembresias).toBe(0);
    expect(d!.socioDesde).toBe('2026-01-15');
    expect(d!.ultimoIngreso).toBeNull();
    expect(d!.ingresosUltimos30Dias).toBe(0);
    expect(d!.historialPagos).toEqual([]);
    expect(d!.historialIngresos).toEqual([]);
  });

  it('socio inactivo devuelve estado socio-inactivo', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 1);
    db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(id);
    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d!.estado).toBe('socio-inactivo');
  });

  it('socio con membresía vigente: estado vigente, totales y socioDesde de la primera membresía', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 1);
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-01-10',
      precioPagado: 14000,
    });
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-04-10',
      precioPagado: 15000,
    });

    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d!.estado).toBe('vigente');
    expect(d!.diasVencida).toBe(0);
    expect(d!.membresiaActual).not.toBeNull();
    expect(d!.membresiaActual!.fechaInicio).toBe('2026-04-10');
    expect(d!.planActual!.nombre).toBe('Mensual');
    expect(d!.totalPagado).toBe(29000);
    expect(d!.cantidadMembresias).toBe(2);
    expect(d!.socioDesde).toBe('2026-01-10');
    expect(d!.historialPagos).toHaveLength(2);
    // Historial ordenado DESC por fecha_inicio
    expect(d!.historialPagos[0]!.fechaInicio).toBe('2026-04-10');
    expect(d!.historialPagos[0]!.planNombre).toBe('Mensual');
  });

  it('socio con membresía vencida: estado vencida y diasVencida positivo', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 1);
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-03-01', // vence 2026-03-31
      precioPagado: 15000,
    });
    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d!.estado).toBe('vencida');
    expect(d!.diasVencida).toBe(16); // 2026-03-31 → 2026-04-16
  });

  it('ingresos últimos 30 días cuenta sólo desde hoy-30 hasta hoy', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 1);
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    // Ingreso hoy (dentro) — fecha_hora explícita porque SQLite datetime('now') no respeta fake timers
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-16 12:00:00')`,
    ).run(id);
    // Ingreso hace 15 días (dentro)
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-01 10:00:00')`,
    ).run(id);
    // Ingreso hace 45 días (fuera)
    db.prepare(
      `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-03-02 10:00:00')`,
    ).run(id);

    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d!.ingresosUltimos30Dias).toBe(2);
    expect(d!.historialIngresos).toHaveLength(3); // historial trae todos, no filtra
    // ultimoIngreso = el más reciente (hoy)
    expect(d!.ultimoIngreso).not.toBeNull();
    expect(d!.ultimoIngreso!.slice(0, 10)).toBe('2026-04-16');
  });

  it('usa todayARG() cuando no se provee hoy en opts', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 9);
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-04-10',
      precioPagado: 15000,
    });
    // Call without hoy in opts — exercises the todayARG() branch
    const d = getSocioDetail(db, id);
    expect(d).not.toBeNull();
    expect(d!.estado).toBe('vigente');
  });

  it('devuelve planActual=null si el plan fue eliminado de la base', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 10);
    const m = createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-04-10',
      precioPagado: 15000,
    });
    // Eliminar el plan para que getPlanById retorne null
    // Disable FK checks and delete the plan to force getPlanById to return null
    db.pragma('foreign_keys = OFF');
    db.prepare('DELETE FROM planes WHERE id = ?').run(planMensualId);
    db.pragma('foreign_keys = ON');
    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d!.membresiaActual).not.toBeNull();
    expect(d!.planActual).toBeNull();
  });

  it('totalPagado suma precios de todos los planes, no sólo el actual', () => {
    fixToday('2026-04-16');
    const id = mkSocio(db, 1);
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-02-01',
      precioPagado: 14000,
    });
    createMembresia(db, {
      socioId: id,
      planId: planTrimestralId,
      fechaInicio: '2026-03-05',
      precioPagado: 40000,
    });
    createMembresia(db, {
      socioId: id,
      planId: planMensualId,
      fechaInicio: '2026-04-10',
      precioPagado: 15000,
    });
    const d = getSocioDetail(db, id, { hoy: '2026-04-16' });
    expect(d!.totalPagado).toBe(69000);
    expect(d!.cantidadMembresias).toBe(3);
  });
});
