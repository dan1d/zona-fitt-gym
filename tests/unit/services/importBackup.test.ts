import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from '../../../src/main/db/migrator';
import {
  validateBackupFile,
  preMigrationBackup,
  importBackupFile,
} from '../../../src/main/services/importBackup.service';

describe('importBackupService', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zonafitt-import-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function createValidDb(filePath: string): void {
    const db = new Database(filePath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    runMigrations(db);
    db.prepare(
      "INSERT INTO settings (key, value, updated_at) VALUES ('test_key', 'imported_val', datetime('now'))",
    ).run();
    db.close();
  }

  describe('validateBackupFile', () => {
    it('returns valid for a proper zonafitt database', () => {
      const backupPath = path.join(tmpDir, 'valid.db');
      createValidDb(backupPath);

      const result = validateBackupFile(backupPath);
      expect(result.valid).toBe(true);
      expect(result.migrationVersion).toBe('007');
    });

    it('returns invalid for a non-existent file', () => {
      const result = validateBackupFile('/nonexistent/file.db');
      expect(result.valid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('returns invalid for a corrupt file', () => {
      const corruptPath = path.join(tmpDir, 'corrupt.db');
      fs.writeFileSync(corruptPath, 'this is not a database');

      const result = validateBackupFile(corruptPath);
      expect(result.valid).toBe(false);
    });

    it('returns invalid for a SQLite file without schema_migrations', () => {
      const noMigrationsPath = path.join(tmpDir, 'no-migrations.db');
      const db = new Database(noMigrationsPath);
      db.exec('CREATE TABLE foo (id INTEGER PRIMARY KEY)');
      db.close();

      const result = validateBackupFile(noMigrationsPath);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('schema_migrations');
    });

    it('returns valid for an older db with fewer migrations', () => {
      const olderPath = path.join(tmpDir, 'older.db');
      const db = new Database(olderPath);
      db.pragma('foreign_keys = ON');
      db.exec(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          version TEXT PRIMARY KEY,
          applied_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      db.exec(`
        CREATE TABLE usuarios (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          rol TEXT NOT NULL DEFAULT 'admin' CHECK(rol IN ('admin', 'recepcionista')),
          activo INTEGER NOT NULL DEFAULT 1,
          must_change_password INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )
      `);
      db.prepare("INSERT INTO schema_migrations (version) VALUES ('001')").run();
      db.close();

      const result = validateBackupFile(olderPath);
      expect(result.valid).toBe(true);
      expect(result.migrationVersion).toBe('001');
    });
  });

  describe('preMigrationBackup', () => {
    it('copies current db to backup dir with timestamp', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);
      const backupDir = path.join(tmpDir, 'backups');

      const backupPath = preMigrationBackup(currentDbPath, backupDir);

      expect(fs.existsSync(backupPath)).toBe(true);
      expect(backupPath).toContain('pre-migration-');
      expect(backupPath).toContain('.db');

      const backupDb = new Database(backupPath, { readonly: true });
      const row = backupDb.prepare("SELECT value FROM settings WHERE key = 'test_key'").get() as
        | { value: string }
        | undefined;
      backupDb.close();
      expect(row?.value).toBe('imported_val');
    });

    it('creates backup directory if it does not exist', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);
      const backupDir = path.join(tmpDir, 'deep', 'nested', 'backups');

      preMigrationBackup(currentDbPath, backupDir);
      expect(fs.existsSync(backupDir)).toBe(true);
    });

    it('does not throw if db file does not exist', () => {
      const backupDir = path.join(tmpDir, 'backups');
      expect(() => preMigrationBackup('/nonexistent/zonafitt.db', backupDir)).not.toThrow();
    });
  });

  describe('importBackupFile', () => {
    it('replaces current db with imported file', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);

      const importPath = path.join(tmpDir, 'import.db');
      const importDb = new Database(importPath);
      importDb.pragma('foreign_keys = ON');
      runMigrations(importDb);
      importDb
        .prepare(
          "INSERT INTO settings (key, value, updated_at) VALUES ('imported', 'yes', datetime('now'))",
        )
        .run();
      importDb.close();

      const backupDir = path.join(tmpDir, 'backups');
      const result = importBackupFile(importPath, currentDbPath, backupDir);

      expect(result.success).toBe(true);

      const newDb = new Database(currentDbPath, { readonly: true });
      const row = newDb.prepare("SELECT value FROM settings WHERE key = 'imported'").get() as
        | { value: string }
        | undefined;
      newDb.close();
      expect(row?.value).toBe('yes');
    });

    it('creates a backup of the current db before importing', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);

      const importPath = path.join(tmpDir, 'import.db');
      createValidDb(importPath);

      const backupDir = path.join(tmpDir, 'backups');
      const result = importBackupFile(importPath, currentDbPath, backupDir);

      expect(result.success).toBe(true);
      expect(result.backupPath).toBeDefined();
      expect(fs.existsSync(result.backupPath!)).toBe(true);
    });

    it('rejects an invalid backup file', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);

      const corruptPath = path.join(tmpDir, 'corrupt.db');
      fs.writeFileSync(corruptPath, 'not a database');

      const backupDir = path.join(tmpDir, 'backups');
      const result = importBackupFile(corruptPath, currentDbPath, backupDir);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('preserves the original db when import file is invalid', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);

      const corruptPath = path.join(tmpDir, 'corrupt.db');
      fs.writeFileSync(corruptPath, 'not a database');

      const backupDir = path.join(tmpDir, 'backups');
      importBackupFile(corruptPath, currentDbPath, backupDir);

      const db = new Database(currentDbPath, { readonly: true });
      const row = db.prepare("SELECT value FROM settings WHERE key = 'test_key'").get() as
        | { value: string }
        | undefined;
      db.close();
      expect(row?.value).toBe('imported_val');
    });

    it('runs pending migrations on imported db with older schema', () => {
      const currentDbPath = path.join(tmpDir, 'zonafitt.db');
      createValidDb(currentDbPath);

      const olderPath = path.join(tmpDir, 'older.db');
      const olderDb = new Database(olderPath);
      olderDb.pragma('foreign_keys = ON');
      runMigrations(olderDb);
      olderDb.close();

      const backupDir = path.join(tmpDir, 'backups');
      const result = importBackupFile(olderPath, currentDbPath, backupDir);
      expect(result.success).toBe(true);
    });
  });
});
