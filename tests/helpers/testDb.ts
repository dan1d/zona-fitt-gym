import Database from 'better-sqlite3';
import { runMigrations } from '../../src/main/db/migrator';

export function makeTestDb(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
  return db;
}
