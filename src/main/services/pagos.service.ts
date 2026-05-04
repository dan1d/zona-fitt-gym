import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type { Pago, MetodoPago } from '@shared/types/models';
import { SQL_NOW } from '../utils/datetime';

interface PagoRow {
  id: number;
  membresia_id: number;
  monto: number;
  metodo_pago: MetodoPago;
  fecha_pago: string;
  nota: string | null;
  created_at: string;
}

function fromRow(row: PagoRow): Pago {
  return {
    id: row.id,
    membresiaId: row.membresia_id,
    monto: row.monto,
    metodoPago: row.metodo_pago,
    fechaPago: row.fecha_pago,
    nota: row.nota,
    createdAt: row.created_at,
  };
}

const SELECT_COLS = 'id, membresia_id, monto, metodo_pago, fecha_pago, nota, created_at';

export interface CreatePagoArgs {
  membresiaId: number;
  monto: number;
  metodoPago?: MetodoPago;
  nota?: string;
}

export function createPago(db: Database.Database, args: CreatePagoArgs): Pago {
  const membresia = db
    .prepare('SELECT id, saldo_pendiente, cuotas_pactadas FROM membresias WHERE id = ?')
    .get(args.membresiaId) as
    | { id: number; saldo_pendiente: number; cuotas_pactadas: number }
    | undefined;

  if (!membresia) {
    throw new AppError('NOT_FOUND', `Membresía ${args.membresiaId} no existe`);
  }

  if (membresia.saldo_pendiente <= 0) {
    throw new AppError('VALIDATION', 'La membresía ya está completamente pagada');
  }

  const pagosCount = (
    db
      .prepare('SELECT COUNT(*) as cnt FROM pagos WHERE membresia_id = ?')
      .get(args.membresiaId) as { cnt: number }
  ).cnt;

  if (pagosCount >= membresia.cuotas_pactadas) {
    throw new AppError(
      'VALIDATION',
      `Se alcanzó el máximo de ${membresia.cuotas_pactadas} cuota(s)`,
    );
  }

  const monto = Math.min(args.monto, membresia.saldo_pendiente);
  const metodoPago = args.metodoPago ?? 'efectivo';

  const run = db.transaction(() => {
    const res = db
      .prepare(
        `INSERT INTO pagos (membresia_id, monto, metodo_pago, fecha_pago, nota)
         VALUES (?, ?, ?, ${SQL_NOW}, ?)`,
      )
      .run(args.membresiaId, monto, metodoPago, args.nota ?? null);

    db.prepare(
      `UPDATE membresias
       SET precio_pagado = precio_pagado + ?,
           saldo_pendiente = MAX(0, saldo_pendiente - ?)
       WHERE id = ?`,
    ).run(monto, monto, args.membresiaId);

    return db
      .prepare(`SELECT ${SELECT_COLS} FROM pagos WHERE id = ?`)
      .get(Number(res.lastInsertRowid)) as PagoRow;
  });

  return fromRow(run());
}

export function getPagosByMembresia(db: Database.Database, membresiaId: number): Pago[] {
  const rows = db
    .prepare(`SELECT ${SELECT_COLS} FROM pagos WHERE membresia_id = ? ORDER BY fecha_pago ASC`)
    .all(membresiaId) as PagoRow[];
  return rows.map(fromRow);
}
