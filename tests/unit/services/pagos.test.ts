import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { createPago, getPagosByMembresia } from '../../../src/main/services/pagos.service';
import { AppError } from '../../../src/shared/types/errors';

describe('pagosService', () => {
  let db: Database.Database;
  let planMensualId: number;
  let socioId: number;

  function crearSocio(dni: string) {
    return createSocio(db, {
      nombre: 'Test',
      apellido: 'Pagos',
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
    socioId = crearSocio('30000001').id;
  });

  afterEach(() => {
    db.close();
  });

  describe('createPago', () => {
    it('crea un pago para membresía con saldo pendiente y actualiza saldo', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 5000,
        cuotasPactadas: 3,
        fechaLimitePago: '2026-04-15',
      });
      // saldo_pendiente = 15000 - 5000 = 10000
      const pago = createPago(db, { membresiaId: m.id, monto: 5000 });
      expect(pago.id).toBeGreaterThan(0);
      expect(pago.membresiaId).toBe(m.id);
      expect(pago.monto).toBe(5000);
      expect(pago.metodoPago).toBe('efectivo');
      expect(pago.nota).toBeNull();
      expect(typeof pago.fechaPago).toBe('string');
      expect(typeof pago.createdAt).toBe('string');

      // Verificar que saldo_pendiente se actualizó
      const row = db
        .prepare('SELECT saldo_pendiente, precio_pagado FROM membresias WHERE id = ?')
        .get(m.id) as { saldo_pendiente: number; precio_pagado: number };
      expect(row.saldo_pendiente).toBe(5000);
      expect(row.precio_pagado).toBe(10000);
    });

    it('usa efectivo como metodoPago por defecto', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 5000,
        cuotasPactadas: 3,
      });
      const pago = createPago(db, { membresiaId: m.id, monto: 3000 });
      expect(pago.metodoPago).toBe('efectivo');
    });

    it('acepta metodoPago explícito', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 5000,
        cuotasPactadas: 3,
      });
      const pago = createPago(db, {
        membresiaId: m.id,
        monto: 3000,
        metodoPago: 'transferencia',
      });
      expect(pago.metodoPago).toBe('transferencia');
    });

    it('guarda la nota cuando se provee', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 5000,
        cuotasPactadas: 3,
      });
      const pago = createPago(db, {
        membresiaId: m.id,
        monto: 3000,
        nota: 'Pago parcial abril',
      });
      expect(pago.nota).toBe('Pago parcial abril');
    });

    it('capea el monto al saldo_pendiente si se excede', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 5000,
        cuotasPactadas: 3,
      });
      // saldo_pendiente = 10000, intentamos pagar 50000
      const pago = createPago(db, { membresiaId: m.id, monto: 50000 });
      expect(pago.monto).toBe(10000);

      const row = db.prepare('SELECT saldo_pendiente FROM membresias WHERE id = ?').get(m.id) as {
        saldo_pendiente: number;
      };
      expect(row.saldo_pendiente).toBe(0);
    });

    it('lanza NOT_FOUND si la membresía no existe', () => {
      try {
        createPago(db, { membresiaId: 99999, monto: 5000 });
        throw new Error('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('NOT_FOUND');
      }
    });

    it('lanza VALIDATION si la membresía ya está completamente pagada', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 15000, // pago completo, saldo_pendiente = 0
      });
      try {
        createPago(db, { membresiaId: m.id, monto: 1000 });
        throw new Error('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('VALIDATION');
        expect((err as AppError).message).toContain('completamente pagada');
      }
    });

    it('lanza VALIDATION si se alcanzó el máximo de cuotas', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 5000,
        cuotasPactadas: 2, // max 2 cuotas (1 ya creada por createMembresia)
      });
      // createMembresia already inserted 1 pago (the initial 5000)
      // So we can add 1 more (total 2 = cuotasPactadas)
      createPago(db, { membresiaId: m.id, monto: 3000 });
      // Now trying a third should fail
      try {
        createPago(db, { membresiaId: m.id, monto: 2000 });
        throw new Error('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('VALIDATION');
        expect((err as AppError).message).toContain('máximo de 2 cuota(s)');
      }
    });
  });

  describe('getPagosByMembresia', () => {
    it('devuelve array vacío si la membresía no tiene pagos extra', () => {
      // createMembresia with precioPagado=0 doesn't insert a pago record
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 0,
      });
      const pagos = getPagosByMembresia(db, m.id);
      expect(pagos).toEqual([]);
    });

    it('devuelve array vacío para membresía inexistente', () => {
      const pagos = getPagosByMembresia(db, 99999);
      expect(pagos).toEqual([]);
    });

    it('devuelve los pagos ordenados por fecha_pago ASC', () => {
      const m = createMembresia(db, {
        socioId,
        planId: planMensualId,
        fechaInicio: '2026-04-01',
        precioPagado: 3000,
        cuotasPactadas: 4,
      });
      // createMembresia ya creó 1 pago de 3000
      createPago(db, { membresiaId: m.id, monto: 4000, nota: 'segunda cuota' });
      createPago(db, { membresiaId: m.id, monto: 4000, nota: 'tercera cuota' });

      const pagos = getPagosByMembresia(db, m.id);
      expect(pagos).toHaveLength(3);
      expect(pagos[0]!.monto).toBe(3000);
      expect(pagos[1]!.nota).toBe('segunda cuota');
      expect(pagos[2]!.nota).toBe('tercera cuota');
      // All should have correct mapping
      for (const p of pagos) {
        expect(p.membresiaId).toBe(m.id);
        expect(typeof p.id).toBe('number');
        expect(typeof p.fechaPago).toBe('string');
        expect(typeof p.createdAt).toBe('string');
      }
    });
  });
});
