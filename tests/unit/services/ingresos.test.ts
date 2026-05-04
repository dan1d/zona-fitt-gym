import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { AppError } from '../../../src/shared/types/errors';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import {
  checkMembresia,
  listIngresosHoy,
  registrarIngreso,
} from '../../../src/main/services/ingresos.service';

function fixToday(iso: string): void {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(`${iso}T12:00:00Z`));
}

function makeSocioActivo(db: Database.Database): number {
  return createSocio(db, {
    nombre: 'Ana',
    apellido: 'Pérez',
    dni: '32000001',
    telefono: null,
    email: null,
    fechaNacimiento: null,
    observaciones: null,
  }).id;
}

describe('ingresosService', () => {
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

  describe('checkMembresia', () => {
    it('devuelve socio=null si el socio no existe', () => {
      const res = checkMembresia(db, 9999);
      expect(res.socio).toBeNull();
      expect(res.estado).toBe('sin-membresia');
    });

    it('devuelve "socio-inactivo" si el socio está desactivado', () => {
      const id = makeSocioActivo(db);
      db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(id);
      const res = checkMembresia(db, id);
      expect(res.estado).toBe('socio-inactivo');
    });

    it('devuelve "sin-membresia" si el socio nunca tuvo membresía', () => {
      const id = makeSocioActivo(db);
      const res = checkMembresia(db, id);
      expect(res.socio?.id).toBe(id);
      expect(res.membresia).toBeNull();
      expect(res.estado).toBe('sin-membresia');
    });

    it('devuelve "vigente" si la membresía vence hoy o después', () => {
      fixToday('2026-04-16');
      const id = makeSocioActivo(db);
      createMembresia(db, {
        socioId: id,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
      });
      const res = checkMembresia(db, id);
      expect(res.estado).toBe('vigente');
      expect(res.membresia?.fechaVencimiento).toBe('2026-05-16');
    });

    it('devuelve "vencida" con diasVencida positivo si venció', () => {
      fixToday('2026-05-20');
      const id = makeSocioActivo(db);
      createMembresia(db, {
        socioId: id,
        planId: planMensualId,
        fechaInicio: '2026-03-01',
        precioPagado: 15000,
      });
      // Vence 2026-03-31, hoy es 2026-05-20 → 50 días vencida
      const res = checkMembresia(db, id);
      expect(res.estado).toBe('vencida');
      expect(res.diasVencida).toBe(50);
    });
  });

  describe('registrarIngreso', () => {
    it('registra un ingreso exitoso si la membresía está vigente', () => {
      fixToday('2026-04-16');
      const socioId = makeSocioActivo(db);
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
      });
      const ingreso = registrarIngreso(db, {
        socioId,
        metodo: 'dni',
      });
      expect(ingreso.id).toBeGreaterThan(0);
      expect(ingreso.socioId).toBe(socioId);
      expect(ingreso.metodo).toBe('dni');
      expect(ingreso.membresiaId).not.toBeNull();
    });

    it('guarda registradoPorUsuarioId cuando se provee', () => {
      fixToday('2026-04-16');
      const socioId = makeSocioActivo(db);
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
      });
      const ingreso = registrarIngreso(db, {
        socioId,
        metodo: 'manual',
        registradoPorUsuarioId: 1,
      });
      expect(ingreso.registradoPorUsuarioId).toBe(1);
    });

    it('lanza NOT_FOUND si el socio no existe', () => {
      let caught: unknown = null;
      try {
        registrarIngreso(db, { socioId: 9999, metodo: 'dni' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('NOT_FOUND');
    });

    it('lanza FORBIDDEN si el socio está desactivado', () => {
      const socioId = makeSocioActivo(db);
      db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(socioId);
      let caught: unknown = null;
      try {
        registrarIngreso(db, { socioId, metodo: 'dni' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('FORBIDDEN');
    });

    it('lanza MEMBRESIA_INACTIVA si el socio nunca tuvo membresía', () => {
      const socioId = makeSocioActivo(db);
      let caught: unknown = null;
      try {
        registrarIngreso(db, { socioId, metodo: 'dni' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('MEMBRESIA_INACTIVA');
    });

    it('lanza MEMBRESIA_VENCIDA si la membresía venció', () => {
      fixToday('2026-05-20');
      const socioId = makeSocioActivo(db);
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-03-01',
        precioPagado: 15000,
      });
      let caught: unknown = null;
      try {
        registrarIngreso(db, { socioId, metodo: 'dni' });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('MEMBRESIA_VENCIDA');
    });

    it('permite registrar con forzar=true aunque la membresía esté vencida', () => {
      fixToday('2026-05-20');
      const socioId = makeSocioActivo(db);
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-03-01',
        precioPagado: 15000,
      });
      const ingreso = registrarIngreso(db, {
        socioId,
        metodo: 'manual',
        forzar: true,
      });
      expect(ingreso.id).toBeGreaterThan(0);
      // membresiaId debería apuntar a la vencida igual (para auditoría).
      expect(ingreso.membresiaId).not.toBeNull();
    });

    it('permite registrar con forzar=true aunque no tenga membresía', () => {
      const socioId = makeSocioActivo(db);
      // No membresia — forzar bypasses the check
      const ingreso = registrarIngreso(db, {
        socioId,
        metodo: 'manual',
        forzar: true,
      });
      expect(ingreso.id).toBeGreaterThan(0);
      expect(ingreso.membresiaId).toBeNull(); // no membresia → null
    });

    it('forzar=true sigue rechazando si el socio está desactivado', () => {
      const socioId = makeSocioActivo(db);
      db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(socioId);
      let caught: unknown = null;
      try {
        registrarIngreso(db, { socioId, metodo: 'manual', forzar: true });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('FORBIDDEN');
    });
  });

  describe('listIngresosHoy', () => {
    it('devuelve array vacío si no hay ingresos', () => {
      expect(listIngresosHoy(db)).toEqual([]);
    });

    it('devuelve ingresos de hoy ordenados por fecha_hora DESC con datos del socio', () => {
      fixToday('2026-04-16');
      const socioId = makeSocioActivo(db);
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
      });
      // Insertar el ingreso con fecha_hora explícita para que no dependa del reloj real del sistema
      // (SQLite datetime('now') ignora los fake timers de Vitest).
      db.prepare(
        `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-16 12:00:00')`,
      ).run(socioId);
      const rows = listIngresosHoy(db, { hoy: '2026-04-16' });
      expect(rows).toHaveLength(1);
      expect(rows[0]?.socioApellido).toBe('Pérez');
      expect(rows[0]?.socioDni).toBe('32000001');
      expect(rows[0]?.metodo).toBe('dni');
    });

    it('no incluye ingresos de días anteriores', () => {
      fixToday('2026-04-16');
      const socioId = makeSocioActivo(db);
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 15000,
      });
      // Ingreso "ayer" en SQL directo
      db.prepare(
        `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-15 10:00:00')`,
      ).run(socioId);
      // Ingreso "hoy" con fecha_hora explícita para no depender del reloj real del sistema
      // (SQLite datetime('now') ignora los fake timers de Vitest).
      db.prepare(
        `INSERT INTO ingresos (socio_id, metodo, fecha_hora) VALUES (?, 'dni', '2026-04-16 12:00:00')`,
      ).run(socioId);
      const rows = listIngresosHoy(db, { hoy: '2026-04-16' });
      expect(rows).toHaveLength(1);
    });
  });
});
