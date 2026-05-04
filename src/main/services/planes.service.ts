import type Database from 'better-sqlite3';
import { AppError } from '@shared/types/errors';
import type { Plan, PlanInput } from '@shared/types/models';
import { SQL_NOW } from '../utils/datetime';

interface PlanRow {
  id: number;
  nombre: string;
  duracion_dias: number;
  precio: number;
  activo: number;
  created_at: string;
  updated_at: string;
}

function fromRow(row: PlanRow): Plan {
  return {
    id: row.id,
    nombre: row.nombre,
    duracionDias: row.duracion_dias,
    precio: row.precio,
    activo: row.activo === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const SELECT_COLS = 'id, nombre, duracion_dias, precio, activo, created_at, updated_at';

export function listPlanes(
  db: Database.Database,
  opts: { includeInactive?: boolean } = {},
): Plan[] {
  const sql = opts.includeInactive
    ? `SELECT ${SELECT_COLS} FROM planes ORDER BY duracion_dias, nombre`
    : `SELECT ${SELECT_COLS} FROM planes WHERE activo = 1 ORDER BY duracion_dias, nombre`;
  return (db.prepare(sql).all() as PlanRow[]).map(fromRow);
}

export function getPlanById(db: Database.Database, id: number): Plan | null {
  const row = db.prepare(`SELECT ${SELECT_COLS} FROM planes WHERE id = ?`).get(id) as
    | PlanRow
    | undefined;
  return row ? fromRow(row) : null;
}

export function createPlan(db: Database.Database, input: PlanInput): Plan {
  const res = db
    .prepare(
      `INSERT INTO planes (nombre, duracion_dias, precio, activo)
       VALUES (?, ?, ?, 1)`,
    )
    .run(input.nombre, input.duracionDias, input.precio);
  const created = getPlanById(db, Number(res.lastInsertRowid));
  // Recién insertado por esta misma conexión — el SELECT no puede fallar.
  return created!;
}

export function updatePlan(db: Database.Database, id: number, input: PlanInput): Plan {
  const res = db
    .prepare(
      `UPDATE planes
       SET nombre = ?, duracion_dias = ?, precio = ?, updated_at = ${SQL_NOW}
       WHERE id = ?`,
    )
    .run(input.nombre, input.duracionDias, input.precio, id);
  if (res.changes === 0) {
    throw new AppError('NOT_FOUND', `Plan ${id} no existe`);
  }
  return getPlanById(db, id)!;
}

export function togglePlanActive(db: Database.Database, id: number): Plan {
  const current = getPlanById(db, id);
  if (!current) {
    throw new AppError('NOT_FOUND', `Plan ${id} no existe`);
  }
  const next = current.activo ? 0 : 1;
  db.prepare(`UPDATE planes SET activo = ?, updated_at = ${SQL_NOW} WHERE id = ?`).run(next, id);
  return getPlanById(db, id)!;
}
