import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type { Membresia, MetodoPago } from '@shared/types/models';
import { getPlanById } from './planes.service';
import { getSocioById } from './socios.service';

interface MembresiaRow {
  id: number;
  socio_id: number;
  plan_id: number;
  fecha_inicio: string;
  fecha_vencimiento: string;
  precio_pagado: number;
  metodo_pago: MetodoPago;
  saldo_pendiente: number;
  fecha_limite_pago: string | null;
  cuotas_pactadas: number;
  created_at: string;
}

function fromRow(row: MembresiaRow): Membresia {
  return {
    id: row.id,
    socioId: row.socio_id,
    planId: row.plan_id,
    fechaInicio: row.fecha_inicio,
    fechaVencimiento: row.fecha_vencimiento,
    precioPagado: row.precio_pagado,
    metodoPago: row.metodo_pago,
    saldoPendiente: row.saldo_pendiente,
    fechaLimitePago: row.fecha_limite_pago,
    cuotasPactadas: row.cuotas_pactadas,
    createdAt: row.created_at,
  };
}

const SELECT_COLS =
  'id, socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado, metodo_pago, saldo_pendiente, fecha_limite_pago, cuotas_pactadas, created_at';

import { todayARG, SQL_NOW } from '../utils/datetime';

export interface CreateMembresiaArgs {
  socioId: number;
  planId: number;
  fechaInicio?: string;
  precioPagado: number;
  metodoPago?: MetodoPago;
  cuotasPactadas?: number;
  fechaLimitePago?: string;
}

/**
 * Inserta una membresía para el socio. fechaVencimiento se calcula con
 * SQLite `date(fecha, '+N days')` para evitar edge cases de timezone en JS.
 *
 * Valida:
 *  - socio existe y está activo
 *  - plan existe y está activo
 */
export function createMembresia(db: Database.Database, args: CreateMembresiaArgs): Membresia {
  const socio = getSocioById(db, args.socioId);
  if (!socio) {
    throw new AppError('NOT_FOUND', `Socio ${args.socioId} no existe`);
  }
  if (!socio.activo) {
    throw new AppError('VALIDATION', 'El socio está desactivado');
  }
  const plan = getPlanById(db, args.planId);
  if (!plan) {
    throw new AppError('NOT_FOUND', `Plan ${args.planId} no existe`);
  }
  if (!plan.activo) {
    throw new AppError('VALIDATION', 'El plan está desactivado');
  }

  const fechaInicio = args.fechaInicio ?? todayARG();
  const metodoPago = args.metodoPago ?? 'efectivo';
  const cuotasPactadas = args.cuotasPactadas ?? 1;
  const saldoPendiente = Math.max(0, plan.precio - args.precioPagado);
  const fechaLimitePago = args.fechaLimitePago ?? null;

  const run = db.transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO membresias (socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado, metodo_pago, saldo_pendiente, fecha_limite_pago, cuotas_pactadas)
         VALUES (?, ?, ?, date(?, '+' || ? || ' days'), ?, ?, ?, ?, ?)`,
      )
      .run(
        args.socioId,
        args.planId,
        fechaInicio,
        fechaInicio,
        plan.duracionDias,
        args.precioPagado,
        metodoPago,
        saldoPendiente,
        fechaLimitePago,
        cuotasPactadas,
      );

    const membresiaId = Number(res.lastInsertRowid);

    if (args.precioPagado > 0) {
      db.prepare(
        `INSERT INTO pagos (membresia_id, monto, metodo_pago, fecha_pago)
         VALUES (?, ?, ?, ${SQL_NOW})`,
      ).run(membresiaId, args.precioPagado, metodoPago);
    }

    return db
      .prepare(`SELECT ${SELECT_COLS} FROM membresias WHERE id = ?`)
      .get(membresiaId) as MembresiaRow;
  });

  return fromRow(run());
}

export function getCurrentMembresia(db: Database.Database, socioId: number): Membresia | null {
  const row = db
    .prepare(
      `SELECT ${SELECT_COLS} FROM membresias
       WHERE socio_id = ?
       ORDER BY fecha_vencimiento DESC, id DESC
       LIMIT 1`,
    )
    .get(socioId) as MembresiaRow | undefined;
  return row ? fromRow(row) : null;
}

export function getMembresiasHistory(db: Database.Database, socioId: number): Membresia[] {
  const rows = db
    .prepare(
      `SELECT ${SELECT_COLS} FROM membresias
       WHERE socio_id = ?
       ORDER BY fecha_inicio DESC, id DESC`,
    )
    .all(socioId) as MembresiaRow[];
  return rows.map(fromRow);
}

export interface RenovarMembresiaArgs {
  socioId: number;
  planId: number;
  precioPagado: number;
  metodoPago?: MetodoPago;
  cuotasPactadas?: number;
  fechaLimitePago?: string;
}

/**
 * Renueva la membresía del socio. Regla de negocio:
 *   fechaInicio = max(hoy, currentMembresia.fechaVencimiento)
 * — pagar antes de vencer suma días (premia al socio cumplidor), pagar después
 * reinicia desde hoy. Si no hay membresía previa, arranca hoy.
 */
export function renovarMembresia(db: Database.Database, args: RenovarMembresiaArgs): Membresia {
  const hoy = todayARG();
  const current = getCurrentMembresia(db, args.socioId);
  const fechaInicio = current && current.fechaVencimiento > hoy ? current.fechaVencimiento : hoy;

  return createMembresia(db, {
    socioId: args.socioId,
    planId: args.planId,
    fechaInicio,
    precioPagado: args.precioPagado,
    metodoPago: args.metodoPago,
    cuotasPactadas: args.cuotasPactadas,
    fechaLimitePago: args.fechaLimitePago,
  });
}
