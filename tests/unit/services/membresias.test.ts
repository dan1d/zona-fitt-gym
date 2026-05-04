import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { AppError } from '../../../src/shared/types/errors';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import {
  createMembresia,
  getCurrentMembresia,
  getMembresiasHistory,
} from '../../../src/main/services/membresias.service';
import { todayARG } from '../../../src/main/utils/datetime';

describe('membresiasService — core (create/get/history)', () => {
  let db: Database.Database;
  let socioId: number;
  let planMensualId: number;
  let planAnualId: number;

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
    const planes = listPlanes(db);
    planMensualId = planes.find((p) => p.nombre === 'Mensual')!.id;
    planAnualId = planes.find((p) => p.nombre === 'Anual')!.id;
  });

  afterEach(() => {
    db.close();
  });

  describe('createMembresia', () => {
    it('calcula fechaVencimiento = fechaInicio + duracionDias (Mensual)', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
      });
      expect(m.socioId).toBe(socioId);
      expect(m.planId).toBe(planMensualId);
      expect(m.fechaInicio).toBe('2026-04-16');
      expect(m.fechaVencimiento).toBe('2026-05-16');
      expect(m.precioPagado).toBe(15000);
    });

    it('calcula correcto para Anual (365d)', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planAnualId,
        fechaInicio: '2026-04-16',
        precioPagado: 140000,
      });
      expect(m.fechaVencimiento).toBe('2027-04-16');
    });

    it('usa hoy como fechaInicio si no se provee', () => {
      const today = todayARG();
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        precioPagado: 15000,
      });
      expect(m.fechaInicio).toBe(today);
    });

    it('lanza NOT_FOUND si el socio no existe', () => {
      let caught: unknown = null;
      try {
        createMembresia(db, {
          socioId: 9999,
          planId: planMensualId,
          fechaInicio: '2026-04-16',
          precioPagado: 15000,
        });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('NOT_FOUND');
    });

    it('lanza NOT_FOUND si el plan no existe', () => {
      let caught: unknown = null;
      try {
        createMembresia(db, {
          socioId,
          planId: 9999,
          fechaInicio: '2026-04-16',
          precioPagado: 15000,
        });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('NOT_FOUND');
    });

    it('default metodoPago es efectivo', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
      });
      expect(m.metodoPago).toBe('efectivo');
    });

    it('acepta metodoPago = transferencia', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
        metodoPago: 'transferencia',
      });
      expect(m.metodoPago).toBe('transferencia');
    });

    it('acepta metodoPago = otro', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 15000,
        metodoPago: 'otro',
      });
      expect(m.metodoPago).toBe('otro');
    });

    it('lanza VALIDATION si el socio está desactivado', () => {
      db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(socioId);
      let caught: unknown = null;
      try {
        createMembresia(db, {
          socioId,
          planId: planMensualId,
          fechaInicio: '2026-04-16',
          precioPagado: 15000,
        });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('VALIDATION');
      expect((caught as AppError).message).toContain('desactivado');
    });

    it('calcula saldo_pendiente cuando precioPagado < precio del plan', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 5000,
        cuotasPactadas: 3,
        fechaLimitePago: '2026-04-30',
      });
      expect(m.saldoPendiente).toBe(10000);
      expect(m.cuotasPactadas).toBe(3);
      expect(m.fechaLimitePago).toBe('2026-04-30');
    });

    it('no crea pago cuando precioPagado es 0', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-16',
        precioPagado: 0,
      });
      const pagosCount = (
        db.prepare('SELECT COUNT(*) AS n FROM pagos WHERE membresia_id = ?').get(m.id) as {
          n: number;
        }
      ).n;
      expect(pagosCount).toBe(0);
    });

    it('lanza VALIDATION si el plan está inactivo', () => {
      db.prepare('UPDATE planes SET activo = 0 WHERE id = ?').run(planMensualId);
      let caught: unknown = null;
      try {
        createMembresia(db, {
          socioId,
          planId: planMensualId,
          fechaInicio: '2026-04-16',
          precioPagado: 15000,
        });
      } catch (e) {
        caught = e;
      }
      expect(caught).toBeInstanceOf(AppError);
      expect((caught as AppError).code).toBe('VALIDATION');
    });
  });

  describe('getCurrentMembresia', () => {
    it('devuelve null si el socio no tiene membresías', () => {
      expect(getCurrentMembresia(db, socioId)).toBeNull();
    });

    it('devuelve la membresía más reciente por fecha_vencimiento', () => {
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-01-01',
        precioPagado: 15000,
      });
      createMembresia(db, {
        socioId,
        planId: planAnualId,
        fechaInicio: '2026-02-01',
        precioPagado: 140000,
      });
      const current = getCurrentMembresia(db, socioId);
      expect(current?.fechaInicio).toBe('2026-02-01');
      expect(current?.fechaVencimiento).toBe('2027-02-01');
    });
  });

  describe('getMembresiasHistory', () => {
    it('devuelve array vacío si no hay membresías', () => {
      expect(getMembresiasHistory(db, socioId)).toEqual([]);
    });

    it('devuelve todas las membresías del socio ordenadas por fecha_inicio DESC', () => {
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-01-01',
        precioPagado: 15000,
      });
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-03-01',
        precioPagado: 15000,
      });
      createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-02-01',
        precioPagado: 15000,
      });
      const history = getMembresiasHistory(db, socioId);
      expect(history).toHaveLength(3);
      expect(history.map((m) => m.fechaInicio)).toEqual(['2026-03-01', '2026-02-01', '2026-01-01']);
    });
  });
});
