import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import { setSetting } from '../../../src/main/services/settings.service';
import { listDeudores } from '../../../src/main/services/deudores.service';

describe('deudoresService', () => {
  let db: Database.Database;
  let planMensualId: number;

  function crearSocio(dni: string) {
    return createSocio(db, {
      nombre: 'Test',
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

  it('usa todayARG() cuando no se provee hoy', () => {
    const s = crearSocio('30000020');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2020-01-01',
      precioPagado: 15000,
    });
    // Call without hoy — exercises the todayARG() default branch
    const deudores = listDeudores(db);
    expect(deudores.length).toBeGreaterThanOrEqual(1);
  });

  it('devuelve array vacío sin socios vencidos', () => {
    const s = crearSocio('30000001');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 15000,
    });
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toEqual([]);
  });

  it('incluye socio con membresía vencida', () => {
    const s = crearSocio('30000002');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toHaveLength(1);
    expect(deudores[0]!.socio.id).toBe(s.id);
    expect(deudores[0]!.diasAtraso).toBe(15);
  });

  it('clasifica como "grace" dentro del período de gracia', () => {
    const s = crearSocio('30000003');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    const deudores = listDeudores(db, { hoy: '2026-04-05' });
    expect(deudores[0]!.estado).toBe('grace');
    expect(deudores[0]!.diasAtraso).toBe(5);
  });

  it('clasifica como "moroso" después del grace period', () => {
    const s = crearSocio('30000004');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores[0]!.estado).toBe('moroso');
  });

  it('respeta grace_period_dias custom', () => {
    setSetting(db, 'grace_period_dias', '20');
    const s = crearSocio('30000005');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    const deudores = listDeudores(db, { hoy: '2026-04-10' });
    expect(deudores[0]!.estado).toBe('grace');
  });

  it('no incluye socios inactivos', () => {
    const s = crearSocio('30000006');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(s.id);
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toEqual([]);
  });

  it('no incluye socios sin membresías', () => {
    crearSocio('30000007');
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toEqual([]);
  });

  it('incluye deudor con saldo pendiente (motivo saldo-pendiente) y membresía vigente', () => {
    const s = crearSocio('30000010');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-04-01',
      precioPagado: 5000,
      cuotasPactadas: 3,
      fechaLimitePago: '2026-04-15',
    });
    // Membresía vigente (no vencida) pero con saldo pendiente
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toHaveLength(1);
    expect(deudores[0]!.motivoDeuda).toBe('saldo-pendiente');
    expect(deudores[0]!.saldoPendiente).toBe(10000);
  });

  it('incluye deudor con ambos motivos (vencida + saldo)', () => {
    const s = crearSocio('30000011');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 5000,
      cuotasPactadas: 3,
    });
    // vencida (2026-03-31 < 2026-04-15) AND saldo pendiente
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toHaveLength(1);
    expect(deudores[0]!.motivoDeuda).toBe('ambos');
  });

  it('devuelve plan=null cuando el plan fue eliminado', () => {
    const s = crearSocio('30000012');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    // Disable FK checks temporarily and delete the plan to force the null branch in buildPlan
    db.pragma('foreign_keys = OFF');
    db.prepare('DELETE FROM planes WHERE id = ?').run(planMensualId);
    db.pragma('foreign_keys = ON');
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores).toHaveLength(1);
    expect(deudores[0]!.plan).toBeNull();
  });

  it('ordena por diasAtraso DESC (más moroso primero)', () => {
    const s1 = crearSocio('30000008');
    const s2 = crearSocio('30000009');
    createMembresia(db, {
      socioId: s1.id,
      planId: planMensualId,
      fechaInicio: '2026-02-01',
      precioPagado: 15000,
    });
    createMembresia(db, {
      socioId: s2.id,
      planId: planMensualId,
      fechaInicio: '2026-03-01',
      precioPagado: 15000,
    });
    const deudores = listDeudores(db, { hoy: '2026-04-15' });
    expect(deudores[0]!.diasAtraso).toBeGreaterThan(deudores[1]!.diasAtraso);
  });
});
