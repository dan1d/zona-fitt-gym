import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { runMigrations } from '../../../src/main/db/migrator';

/**
 * Migration 003 siembra los 4 planes default.
 * - Mensual (30d), Trimestral (90d), Semestral (180d), Anual (365d)
 * - activo = 1
 * - Precios son placeholders editables por la admin (precio >= 0)
 * - Idempotente: re-ejecutar no duplica
 */
describe('migration 003 — seed planes', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  it('siembra los 4 planes con las duraciones correctas', () => {
    const rows = db
      .prepare('SELECT nombre, duracion_dias, activo FROM planes ORDER BY duracion_dias')
      .all();
    expect(rows).toEqual([
      { nombre: 'Mensual', duracion_dias: 30, activo: 1 },
      { nombre: 'Trimestral', duracion_dias: 90, activo: 1 },
      { nombre: 'Semestral', duracion_dias: 180, activo: 1 },
      { nombre: 'Anual', duracion_dias: 365, activo: 1 },
    ]);
  });

  it('todos los planes tienen precio >= 0', () => {
    const rows = db.prepare('SELECT nombre, precio FROM planes').all() as {
      nombre: string;
      precio: number;
    }[];
    expect(rows).toHaveLength(4);
    for (const r of rows) {
      expect(r.precio).toBeGreaterThanOrEqual(0);
    }
  });

  it('es idempotente: re-ejecutar migraciones no duplica planes', () => {
    runMigrations(db);
    runMigrations(db);
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM planes').get() as { n: number };
    expect(n).toBe(4);
  });
});
