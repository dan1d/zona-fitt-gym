import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { runMigrations } from '../db/migrator';

export interface ValidationResult {
  valid: boolean;
  migrationVersion?: string;
  error?: string;
}

export interface ImportResult {
  success: boolean;
  backupPath?: string;
  error?: string;
}

export function validateBackupFile(filePath: string): ValidationResult {
  try {
    if (!fs.existsSync(filePath)) {
      return { valid: false, error: 'El archivo no existe' };
    }

    const db = new Database(filePath, { readonly: true });

    try {
      const table = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'")
        .get() as { name: string } | undefined;

      if (!table) {
        db.close();
        return {
          valid: false,
          error: 'No es una base de datos de Zona Fitt (falta tabla schema_migrations)',
        };
      }

      const row = db
        .prepare('SELECT version FROM schema_migrations ORDER BY version DESC LIMIT 1')
        .get() as { version: string } | undefined;

      db.close();
      return { valid: true, migrationVersion: row?.version ?? '000' };
    } catch {
      try {
        db.close();
      } catch {
        /* already closed or corrupt */
      }
      return { valid: false, error: 'No se pudo leer la base de datos' };
    }
  } catch {
    return { valid: false, error: 'El archivo no es una base de datos SQLite válida' };
  }
}

export function preMigrationBackup(currentDbPath: string, backupDir: string): string {
  fs.mkdirSync(backupDir, { recursive: true });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `pre-migration-${timestamp}.db`);

  if (fs.existsSync(currentDbPath)) {
    fs.copyFileSync(currentDbPath, backupPath);
  }

  return backupPath;
}

export function importBackupFile(
  importPath: string,
  currentDbPath: string,
  backupDir: string,
): ImportResult {
  const validation = validateBackupFile(importPath);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const backupPath = preMigrationBackup(currentDbPath, backupDir);

  fs.copyFileSync(importPath, currentDbPath);

  const db = new Database(currentDbPath);
  try {
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    runMigrations(db);
    db.close();
  } catch (err) {
    db.close();
    if (fs.existsSync(backupPath)) {
      fs.copyFileSync(backupPath, currentDbPath);
    }
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Error al migrar la base importada',
    };
  }

  return { success: true, backupPath };
}
