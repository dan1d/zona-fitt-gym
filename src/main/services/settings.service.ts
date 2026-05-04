import type Database from 'better-sqlite3';
import { SQL_NOW } from '../utils/datetime';

const DEFAULT_GRACE_PERIOD = 10;

export function getSetting(db: Database.Database, key: string): string | null {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

export function setSetting(db: Database.Database, key: string, value: string): void {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ${SQL_NOW})
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, value);
}

export function getGracePeriodDias(db: Database.Database): number {
  const raw = getSetting(db, 'grace_period_dias');
  if (!raw) return DEFAULT_GRACE_PERIOD;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_GRACE_PERIOD;
}
