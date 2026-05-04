import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../../src/main/db/migrator';

describe('runMigrations', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');
  });

  afterEach(() => {
    db.close();
  });

  function tableNames(): string[] {
    return db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all()
      .map((r) => (r as { name: string }).name);
  }

  it('crea la tabla schema_migrations', () => {
    runMigrations(db);
    expect(tableNames()).toContain('schema_migrations');
  });

  it('aplica la migración 001 y crea las 5 tablas del dominio', () => {
    runMigrations(db);
    const names = tableNames();
    expect(names).toContain('usuarios');
    expect(names).toContain('planes');
    expect(names).toContain('socios');
    expect(names).toContain('membresias');
    expect(names).toContain('ingresos');
  });

  it('registra todas las versiones en schema_migrations', () => {
    runMigrations(db);
    const rows = db.prepare('SELECT version FROM schema_migrations ORDER BY version').all();
    expect(rows).toEqual([
      { version: '001' },
      { version: '002' },
      { version: '003' },
      { version: '004' },
      { version: '005' },
      { version: '006' },
      { version: '007' },
    ]);
  });

  it('es idempotente — correr dos veces no duplica versiones ni falla', () => {
    runMigrations(db);
    runMigrations(db);
    const rows = db.prepare('SELECT COUNT(*) AS n FROM schema_migrations').get() as { n: number };
    expect(rows.n).toBe(7);
  });

  it('al correr dos veces las tablas siguen ahí y son consultables', () => {
    runMigrations(db);
    runMigrations(db);
    expect(() => db.prepare('SELECT * FROM socios').all()).not.toThrow();
  });
});
