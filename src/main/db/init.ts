import path from 'node:path';
import { app } from 'electron';
import { getDb } from './connection';
import { runMigrations } from './migrator';
import { preMigrationBackup } from '../services/importBackup.service';

export function initDb(): void {
  const db = getDb();
  const dbPath = path.join(app.getPath('userData'), 'zonafitt.db');
  const backupDir = path.join(app.getPath('userData'), 'backups');
  preMigrationBackup(dbPath, backupDir);
  runMigrations(db);
}
