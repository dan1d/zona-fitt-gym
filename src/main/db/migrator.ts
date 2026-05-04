import type Database from 'better-sqlite3';
import initial_001 from './migrations/001_initial_schema.sql?raw';
import seed_admin_002 from './migrations/002_seed_admin.sql?raw';
import seed_planes_003 from './migrations/003_seed_planes.sql?raw';
import add_metodo_pago_004 from './migrations/004_add_metodo_pago.sql?raw';
import create_settings_005 from './migrations/005_create_settings.sql?raw';
import add_pagos_006 from './migrations/006_add_pagos.sql?raw';
import create_sorteos_007 from './migrations/007_create_sorteos.sql?raw';

type Migration = { version: string; sql: string };

// Registro ordenado. Al agregar migraciones futuras, importar el .sql arriba
// y empujar al arreglo en orden de versión ascendente.
export const MIGRATIONS: readonly Migration[] = [
  { version: '001', sql: initial_001 },
  { version: '002', sql: seed_admin_002 },
  { version: '003', sql: seed_planes_003 },
  { version: '004', sql: add_metodo_pago_004 },
  { version: '005', sql: create_settings_005 },
  { version: '006', sql: add_pagos_006 },
  { version: '007', sql: create_sorteos_007 },
] as const;

type MigrationRow = { version: string };

export function runMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now', '-3 hours'))
    )
  `);

  const applied = new Set(
    (db.prepare('SELECT version FROM schema_migrations').all() as MigrationRow[]).map(
      (r) => r.version,
    ),
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    const run = db.transaction(() => {
      db.exec(migration.sql);
      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(migration.version);
    });
    run();
  }
}
