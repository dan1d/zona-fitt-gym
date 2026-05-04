---
name: sqlite-persistence
description: Use whenever touching src/main/db/ (connection, migrator, migrations/*.sql) or any service that reads/writes SQLite (src/main/services/*.service.ts). Encodes better-sqlite3 patterns — sync API is fine because main-process, prepared statements everywhere, idempotent migrations numbered NNN_*.sql, DB path at app.getPath('userData')/zonafitt.db, transactions via db.transaction(), testing with SQLite :memory: and a fresh migrator per spec, the 5-table schema (usuarios/planes/socios/membresias/ingresos), and why DNI uniqueness belongs on the DB as a constraint AND in the service as a check.
metadata:
  version: "1.0.0"
---

# SQLite Persistence — better-sqlite3

Persistencia 100% local en `better-sqlite3`. Sync API en main process está bien — no bloquea renderer. Principios: prepared statements siempre, migraciones idempotentes, testing con `:memory:`.

## Conexión

```ts
// src/main/db/connection.ts
import Database from 'better-sqlite3';
import { app } from 'electron';
import path from 'node:path';

let _db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (_db) return _db;
  const dbPath = path.join(app.getPath('userData'), 'zonafitt.db');
  _db = new Database(dbPath);
  _db.pragma('journal_mode = WAL');
  _db.pragma('foreign_keys = ON');
  return _db;
}

export function closeDb() {
  _db?.close();
  _db = null;
}
```

**Notas:**
- `journal_mode = WAL` → mejor concurrencia y durabilidad
- `foreign_keys = ON` → por defecto están OFF en SQLite (!)
- Singleton lazy — primer `getDb()` abre y cachea

## Migraciones — NNN_<desc>.sql, idempotentes

```
src/main/db/migrations/
├── 001_initial_schema.sql
├── 002_seed_admin_and_plans.sql
├── 003_add_observaciones_to_socios.sql
└── ...
```

**Runner:**

```ts
// src/main/db/migrator.ts
export function runMigrations(db: Database.Database) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  const applied = new Set(
    db.prepare('SELECT version FROM schema_migrations').all().map((r: any) => r.version),
  );

  const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

  for (const file of files) {
    const version = file.split('_')[0];
    if (applied.has(version)) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    const run = db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version) VALUES (?)').run(version);
    });
    run();
  }
}
```

**Cada migration file:**
- `CREATE TABLE IF NOT EXISTS` (idempotente)
- `CREATE INDEX IF NOT EXISTS`
- `INSERT OR IGNORE` para seeds

## Schema v1 — 5 tablas

```sql
-- 001_initial_schema.sql

CREATE TABLE IF NOT EXISTS usuarios (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  username              TEXT NOT NULL UNIQUE,
  password_hash         TEXT NOT NULL,
  rol                   TEXT NOT NULL CHECK (rol IN ('admin', 'recepcionista')),
  activo                INTEGER NOT NULL DEFAULT 1,
  must_change_password  INTEGER NOT NULL DEFAULT 0,
  created_at            TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at            TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS planes (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre        TEXT NOT NULL,
  duracion_dias INTEGER NOT NULL CHECK (duracion_dias > 0),
  precio        REAL NOT NULL CHECK (precio >= 0),
  activo        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS socios (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre            TEXT NOT NULL,
  apellido          TEXT NOT NULL,
  dni               TEXT NOT NULL UNIQUE,
  telefono          TEXT,
  email             TEXT,
  fecha_nacimiento  TEXT,
  observaciones     TEXT,
  activo            INTEGER NOT NULL DEFAULT 1,
  created_at        TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_socios_dni ON socios(dni);
CREATE INDEX IF NOT EXISTS idx_socios_apellido ON socios(apellido);

CREATE TABLE IF NOT EXISTS membresias (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  socio_id            INTEGER NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
  plan_id             INTEGER NOT NULL REFERENCES planes(id),
  fecha_inicio        TEXT NOT NULL,
  fecha_vencimiento   TEXT NOT NULL,
  precio_pagado       REAL NOT NULL,
  created_at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_membresias_socio ON membresias(socio_id);
CREATE INDEX IF NOT EXISTS idx_membresias_venc ON membresias(fecha_vencimiento);

CREATE TABLE IF NOT EXISTS ingresos (
  id                       INTEGER PRIMARY KEY AUTOINCREMENT,
  socio_id                 INTEGER NOT NULL REFERENCES socios(id) ON DELETE CASCADE,
  membresia_id             INTEGER REFERENCES membresias(id),
  metodo                   TEXT NOT NULL CHECK (metodo IN ('manual', 'dni', 'fingerprint')),
  fecha_hora               TEXT NOT NULL DEFAULT (datetime('now')),
  registrado_por_usuario_id INTEGER REFERENCES usuarios(id)
);

CREATE INDEX IF NOT EXISTS idx_ingresos_socio ON ingresos(socio_id);
CREATE INDEX IF NOT EXISTS idx_ingresos_fecha ON ingresos(fecha_hora);
```

**Constraints — defensa en DB, no solo en service:**
- `UNIQUE (dni)` → duplicado se rechaza a nivel SQLite
- `CHECK (rol IN ...)` → invalida valores malos antes de persistir
- `ON DELETE CASCADE` en membresías/ingresos → borrar socio limpia rastro
- `FOREIGN KEY` con `foreign_keys = ON` → referencias válidas

## Services — prepared statements siempre

```ts
// src/main/services/socios.service.ts
import { getDb } from '../db/connection';
import { AppError } from '../../shared/types/errors';
import type { CreateSocioInput, Socio, SocioFilter } from '../../shared/types/models';

export const sociosService = {
  create(input: CreateSocioInput): Socio {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO socios (nombre, apellido, dni, telefono, email, fecha_nacimiento, observaciones)
      VALUES (@nombre, @apellido, @dni, @telefono, @email, @fecha_nacimiento, @observaciones)
      RETURNING *
    `);
    try {
      return stmt.get(input) as Socio;
    } catch (err: any) {
      if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' && /dni/.test(err.message)) {
        throw new AppError('DUPLICATE_DNI', `DNI ${input.dni} ya existe.`);
      }
      throw err;
    }
  },

  findById(id: number): Socio | null {
    const row = getDb().prepare('SELECT * FROM socios WHERE id = ?').get(id);
    return (row as Socio) ?? null;
  },

  search(query: string): Socio[] {
    const q = `%${query}%`;
    return getDb().prepare(`
      SELECT * FROM socios
      WHERE activo = 1
        AND (nombre LIKE ? OR apellido LIKE ? OR dni LIKE ?)
      ORDER BY apellido, nombre
      LIMIT 50
    `).all(q, q, q) as Socio[];
  },
  // ... etc
};
```

**Reglas:**
- Prepared statement con **named parameters** (`@field`) cuando sea posible — más legible
- `.get()` para una fila, `.all()` para N, `.run()` para mutaciones sin retorno
- `RETURNING *` post-insert/update para obtener la fila completa
- Mappear errores SQLite nativos → `AppError` con code cerrado

## Transacciones

```ts
renewMembresia(socioId: number, planId: number): Membresia {
  const db = getDb();
  const fn = db.transaction((socioId: number, planId: number) => {
    const plan = db.prepare('SELECT * FROM planes WHERE id = ? AND activo = 1').get(planId) as Plan;
    if (!plan) throw new AppError('NOT_FOUND', 'Plan no encontrado o inactivo.');

    const hoy = new Date().toISOString().slice(0, 10);
    const venc = addDays(hoy, plan.duracion_dias);

    return db.prepare(`
      INSERT INTO membresias (socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado)
      VALUES (?, ?, ?, ?, ?)
      RETURNING *
    `).get(socioId, planId, hoy, venc, plan.precio) as Membresia;
  });
  return fn(socioId, planId);
}
```

**`db.transaction(fn)`** devuelve una función — cualquier `throw` dentro hace rollback automático. Anidar transacciones es seguro (usa savepoints).

## Testing — SQLite `:memory:`

```ts
// tests/setup.ts
import Database from 'better-sqlite3';
import { runMigrationsOn } from '../src/main/db/migrator';

export function makeTestDb() {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrationsOn(db);  // variante que acepta db como param
  return db;
}
```

```ts
// tests/unit/services/socios.service.test.ts
import { describe, it, expect, beforeEach } from 'vitest';
import { makeTestDb } from '../../setup';

describe('SociosService', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
    // injection: service acepta db opcional para testing
  });

  it('crea un socio con DNI válido', () => {
    const socio = sociosService.create({ nombre: 'Juan', apellido: 'Pérez', dni: '12345678' });
    expect(socio.id).toBeGreaterThan(0);
  });

  it('rechaza DNI duplicado con AppError(DUPLICATE_DNI)', () => {
    sociosService.create({ nombre: 'A', apellido: 'B', dni: '12345678' });
    expect(() => sociosService.create({ nombre: 'C', apellido: 'D', dni: '12345678' }))
      .toThrow(expect.objectContaining({ code: 'DUPLICATE_DNI' }));
  });
});
```

**Patrón DI:** el service debe aceptar una `db` opcional para testing. En producción usa `getDb()`; en tests, el DB en memoria.

## Backup automático

```ts
// src/main/db/backup.ts
export function backupDb() {
  const src = path.join(app.getPath('userData'), 'zonafitt.db');
  const dest = path.join(app.getPath('userData'), 'backups', `${today()}.db`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  getDb().backup(dest);  // API nativa de better-sqlite3
  pruneOldBackups(30);   // mantener últimos 30 días
}
```

Llamar en `app.on('before-quit', backupDb)`.

## Antipatrones

- ❌ String concat en SQL — siempre parameters
- ❌ `.all()` sin `LIMIT` en búsquedas (tabla puede crecer)
- ❌ Migraciones no idempotentes (`CREATE TABLE` sin `IF NOT EXISTS`)
- ❌ `foreign_keys` sin activar — sin pragma, `FOREIGN KEY` no se enforcea
- ❌ Abrir DB en renderer — va en main process
- ❌ Tests que escriben un archivo real en disco — usar `:memory:`
- ❌ Olvidarse de `RETURNING *` y tener que hacer un segundo SELECT

## Ver también

- `zonafitt-patterns` — TDD + structure
- `electron-ipc-contract` — handlers que llaman a estos services
- `membership-domain` — reglas sobre membresías e ingresos
