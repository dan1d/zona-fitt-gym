import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';

export function getBackupFilename(date?: Date): string {
  const d = date ?? new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}.db`;
}

export function prepareBackupFile(db: Database.Database, dbPath: string, destDir: string): string {
  fs.mkdirSync(destDir, { recursive: true });
  db.pragma('wal_checkpoint(TRUNCATE)');
  const destPath = path.join(destDir, getBackupFilename());
  fs.copyFileSync(dbPath, destPath);
  return destPath;
}

export function cleanupTempFile(filePath: string): void {
  try {
    fs.unlinkSync(filePath);
  } catch {
    // File may already be deleted — safe to ignore
  }
}
