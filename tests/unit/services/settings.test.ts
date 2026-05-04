import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import {
  getSetting,
  setSetting,
  getGracePeriodDias,
} from '../../../src/main/services/settings.service';

describe('settingsService', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  describe('getSetting', () => {
    it('devuelve el valor seed de grace_period_dias', () => {
      expect(getSetting(db, 'grace_period_dias')).toBe('10');
    });

    it('devuelve null para una key inexistente', () => {
      expect(getSetting(db, 'nonexistent_key')).toBeNull();
    });
  });

  describe('setSetting', () => {
    it('actualiza un valor existente', () => {
      setSetting(db, 'grace_period_dias', '15');
      expect(getSetting(db, 'grace_period_dias')).toBe('15');
    });

    it('crea un nuevo setting si no existe', () => {
      setSetting(db, 'nuevo_flag', 'true');
      expect(getSetting(db, 'nuevo_flag')).toBe('true');
    });

    it('actualiza updated_at al escribir', () => {
      setSetting(db, 'grace_period_dias', '20');
      const row = db
        .prepare('SELECT updated_at FROM settings WHERE key = ?')
        .get('grace_period_dias') as { updated_at: string };
      expect(row.updated_at).toBeTruthy();
    });
  });

  describe('getGracePeriodDias', () => {
    it('devuelve 10 por defecto (seed)', () => {
      expect(getGracePeriodDias(db)).toBe(10);
    });

    it('refleja cambios via setSetting', () => {
      setSetting(db, 'grace_period_dias', '5');
      expect(getGracePeriodDias(db)).toBe(5);
    });

    it('devuelve 10 si el valor no es numérico', () => {
      setSetting(db, 'grace_period_dias', 'abc');
      expect(getGracePeriodDias(db)).toBe(10);
    });

    it('devuelve 10 si el valor es negativo', () => {
      setSetting(db, 'grace_period_dias', '-5');
      expect(getGracePeriodDias(db)).toBe(10);
    });

    it('devuelve 10 si la key no existe (raw es null)', () => {
      db.prepare("DELETE FROM settings WHERE key = 'grace_period_dias'").run();
      expect(getGracePeriodDias(db)).toBe(10);
    });
  });
});
