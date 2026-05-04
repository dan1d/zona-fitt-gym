import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { AppError } from '../../../src/shared/types/errors';
import {
  createPlan,
  getPlanById,
  listPlanes,
  togglePlanActive,
  updatePlan,
} from '../../../src/main/services/planes.service';

describe('planesService', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  describe('listPlanes', () => {
    it('lista los 4 planes seed ordenados por duración', () => {
      const rows = listPlanes(db);
      expect(rows.map((p) => p.nombre)).toEqual(['Mensual', 'Trimestral', 'Semestral', 'Anual']);
      expect(rows[0]?.duracionDias).toBe(30);
      expect(rows[0]?.activo).toBe(true);
    });

    it('oculta planes inactivos por defecto', () => {
      db.prepare('UPDATE planes SET activo = 0 WHERE nombre = ?').run('Anual');
      const rows = listPlanes(db);
      expect(rows.map((p) => p.nombre)).toEqual(['Mensual', 'Trimestral', 'Semestral']);
    });

    it('incluye inactivos si includeInactive=true', () => {
      db.prepare('UPDATE planes SET activo = 0 WHERE nombre = ?').run('Anual');
      const rows = listPlanes(db, { includeInactive: true });
      expect(rows).toHaveLength(4);
    });
  });

  describe('getPlanById', () => {
    it('devuelve el plan si existe', () => {
      const all = listPlanes(db);
      const mensual = all.find((p) => p.nombre === 'Mensual');
      const fetched = getPlanById(db, mensual!.id);
      expect(fetched?.nombre).toBe('Mensual');
      expect(fetched?.duracionDias).toBe(30);
    });

    it('devuelve null si no existe', () => {
      expect(getPlanById(db, 9999)).toBeNull();
    });
  });

  describe('createPlan', () => {
    it('crea un plan nuevo activo por defecto', () => {
      const created = createPlan(db, {
        nombre: 'Diario',
        duracionDias: 1,
        precio: 2000,
      });
      expect(created.id).toBeGreaterThan(0);
      expect(created.nombre).toBe('Diario');
      expect(created.duracionDias).toBe(1);
      expect(created.precio).toBe(2000);
      expect(created.activo).toBe(true);
    });

    it('rechaza duracion_dias <= 0 (CHECK constraint)', () => {
      expect(() => createPlan(db, { nombre: 'Invalido', duracionDias: 0, precio: 100 })).toThrow();
    });

    it('rechaza precio negativo (CHECK constraint)', () => {
      expect(() => createPlan(db, { nombre: 'Invalido', duracionDias: 7, precio: -10 })).toThrow();
    });
  });

  describe('updatePlan', () => {
    it('actualiza nombre y precio', () => {
      const mensual = listPlanes(db).find((p) => p.nombre === 'Mensual')!;
      const updated = updatePlan(db, mensual.id, {
        nombre: 'Mensual Premium',
        duracionDias: 30,
        precio: 20000,
      });
      expect(updated.nombre).toBe('Mensual Premium');
      expect(updated.precio).toBe(20000);
    });

    it('lanza NOT_FOUND si el plan no existe', () => {
      let caught: unknown = null;
      try {
        updatePlan(db, 9999, { nombre: 'X', duracionDias: 7, precio: 100 });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('NOT_FOUND');
    });
  });

  describe('togglePlanActive', () => {
    it('desactiva un plan activo', () => {
      const mensual = listPlanes(db).find((p) => p.nombre === 'Mensual')!;
      const result = togglePlanActive(db, mensual.id);
      expect(result.activo).toBe(false);
    });

    it('reactiva un plan desactivado', () => {
      const mensual = listPlanes(db).find((p) => p.nombre === 'Mensual')!;
      togglePlanActive(db, mensual.id);
      const reactivated = togglePlanActive(db, mensual.id);
      expect(reactivated.activo).toBe(true);
    });

    it('lanza NOT_FOUND si el plan no existe', () => {
      let caught: unknown = null;
      try {
        togglePlanActive(db, 9999);
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('NOT_FOUND');
    });
  });
});
