import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from '../../../src/main/db/migrator';
import {
  getBackupFilename,
  prepareBackupFile,
  cleanupTempFile,
} from '../../../src/main/services/backup.service';

describe('backupService', () => {
  describe('getBackupFilename', () => {
    it('returns YYYY-MM-DD.db format for a given date', () => {
      const date = new Date(2026, 4, 4); // May 4, 2026
      expect(getBackupFilename(date)).toBe('2026-05-04.db');
    });

    it('pads single-digit month and day', () => {
      const date = new Date(2026, 0, 3); // Jan 3, 2026
      expect(getBackupFilename(date)).toBe('2026-01-03.db');
    });

    it('uses current date when no argument provided', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 11, 25)); // Dec 25, 2026
      expect(getBackupFilename()).toBe('2026-12-25.db');
      vi.useRealTimers();
    });
  });

  describe('prepareBackupFile', () => {
    let tmpDir: string;
    let dbPath: string;
    let destDir: string;
    let db: Database.Database;

    beforeEach(() => {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zonafitt-backup-test-'));
      dbPath = path.join(tmpDir, 'zonafitt.db');
      destDir = path.join(tmpDir, 'backups');

      db = new Database(dbPath);
      db.pragma('journal_mode = WAL');
      db.pragma('foreign_keys = ON');
      runMigrations(db);
    });

    afterEach(() => {
      db.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('creates backup file in destination directory', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 4, 4));

      const result = prepareBackupFile(db, dbPath, destDir);

      expect(result).toBe(path.join(destDir, '2026-05-04.db'));
      expect(fs.existsSync(result)).toBe(true);
      vi.useRealTimers();
    });

    it('creates destination directory if it does not exist', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 4, 4));

      const nestedDest = path.join(tmpDir, 'nested', 'deep', 'backups');
      prepareBackupFile(db, dbPath, nestedDest);

      expect(fs.existsSync(nestedDest)).toBe(true);
      vi.useRealTimers();
    });

    it('backup contains the same data as the original', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 4, 4));

      const backupPath = prepareBackupFile(db, dbPath, destDir);

      const backupDb = new Database(backupPath, { readonly: true });
      const tables = backupDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .all() as { name: string }[];
      backupDb.close();

      const origTables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
        .all() as { name: string }[];

      expect(tables).toEqual(origTables);
      vi.useRealTimers();
    });

    it('flushes WAL before copying', () => {
      db.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES ('test_key', 'test_val', datetime('now'))",
      ).run();

      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 4, 4));

      const backupPath = prepareBackupFile(db, dbPath, destDir);

      const backupDb = new Database(backupPath, { readonly: true });
      const row = backupDb.prepare("SELECT value FROM settings WHERE key = 'test_key'").get() as
        | { value: string }
        | undefined;
      backupDb.close();

      expect(row?.value).toBe('test_val');
      vi.useRealTimers();
    });

    it('returns file size > 0', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 4, 4));

      const backupPath = prepareBackupFile(db, dbPath, destDir);
      const stat = fs.statSync(backupPath);

      expect(stat.size).toBeGreaterThan(0);
      vi.useRealTimers();
    });

    it('overwrites existing backup for the same day', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(2026, 4, 4));

      prepareBackupFile(db, dbPath, destDir);
      db.prepare(
        "INSERT INTO settings (key, value, updated_at) VALUES ('extra', 'data', datetime('now'))",
      ).run();
      const backupPath = prepareBackupFile(db, dbPath, destDir);

      const backupDb = new Database(backupPath, { readonly: true });
      const row = backupDb.prepare("SELECT value FROM settings WHERE key = 'extra'").get() as
        | { value: string }
        | undefined;
      backupDb.close();

      expect(row?.value).toBe('data');
      vi.useRealTimers();
    });
  });

  describe('cleanupTempFile', () => {
    it('removes the specified file', () => {
      const tmpFile = path.join(os.tmpdir(), `zonafitt-test-${Date.now()}.db`);
      fs.writeFileSync(tmpFile, 'test');

      cleanupTempFile(tmpFile);

      expect(fs.existsSync(tmpFile)).toBe(false);
    });

    it('does not throw if file does not exist', () => {
      expect(() => cleanupTempFile('/nonexistent/path/file.db')).not.toThrow();
    });
  });
});
