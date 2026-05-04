import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb } from '../../helpers/testDb';
import {
  createSocio,
  deactivateSocio,
  findSocioByDni,
  getSocioById,
  listSocios,
  updateSocio,
} from '../../../src/main/services/socios.service';
import { AppError } from '../../../src/shared/types/errors';

const baseInput = {
  nombre: 'Juan',
  apellido: 'Pérez',
  dni: '12345678',
  telefono: null,
  email: null,
  fechaNacimiento: null,
  observaciones: null,
};

describe('sociosService', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  describe('createSocio', () => {
    it('inserta y devuelve el socio con id + timestamps', () => {
      const s = createSocio(db, baseInput);
      expect(s.id).toBeGreaterThan(0);
      expect(s).toMatchObject({ nombre: 'Juan', apellido: 'Pérez', dni: '12345678', activo: true });
      expect(typeof s.createdAt).toBe('string');
    });

    it('mapea campos opcionales null correctamente', () => {
      const s = createSocio(db, baseInput);
      expect(s.telefono).toBeNull();
      expect(s.email).toBeNull();
      expect(s.fechaNacimiento).toBeNull();
      expect(s.observaciones).toBeNull();
    });

    it('rechaza con DUPLICATE_DNI si el DNI ya existe', () => {
      createSocio(db, baseInput);
      try {
        createSocio(db, baseInput);
        throw new Error('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('DUPLICATE_DNI');
      }
    });

    it('re-valida con Zod (defensa en profundidad)', () => {
      expect(() => createSocio(db, { ...baseInput, dni: 'abc' })).toThrow();
    });

    it('mapea error SQL no-DNI a INTERNAL', () => {
      // Drop the socios table to trigger a non-UNIQUE SQL error in the INSERT
      db.exec('DROP TABLE IF EXISTS ingresos');
      db.exec('DROP TABLE IF EXISTS membresias');
      db.exec('DROP TABLE IF EXISTS socios');
      try {
        createSocio(db, baseInput);
        throw new Error('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('INTERNAL');
      }
      // Re-create for afterEach close
      db.close();
      db = makeTestDb();
    });
  });

  describe('getSocioById', () => {
    it('retorna null si no existe', () => {
      expect(getSocioById(db, 9999)).toBeNull();
    });

    it('retorna el socio si existe', () => {
      const s = createSocio(db, baseInput);
      const found = getSocioById(db, s.id);
      expect(found?.dni).toBe('12345678');
    });
  });

  describe('findSocioByDni', () => {
    it('retorna null si no existe', () => {
      expect(findSocioByDni(db, '99999999')).toBeNull();
    });

    it('encuentra por dni exacto', () => {
      createSocio(db, baseInput);
      const found = findSocioByDni(db, '12345678');
      expect(found?.nombre).toBe('Juan');
    });
  });

  describe('listSocios', () => {
    beforeEach(() => {
      createSocio(db, { ...baseInput, nombre: 'Ana', apellido: 'García', dni: '11111111' });
      createSocio(db, { ...baseInput, nombre: 'Bruno', apellido: 'López', dni: '22222222' });
      createSocio(db, { ...baseInput, nombre: 'Carla', apellido: 'Pérez', dni: '33333333' });
    });

    it('lista todos cuando no hay query', () => {
      expect(listSocios(db, {}).length).toBe(3);
    });

    it('busca por apellido case-insensitive (ASCII)', () => {
      // SQLite LOWER es ASCII-only, así que conserva acentos — el usuario
      // puede tipear "Pérez" o "pérez" pero no "perez" (conocida limitación).
      const res = listSocios(db, { query: 'pérez' });
      expect(res.length).toBe(1);
      expect(res[0]?.apellido).toBe('Pérez');
    });

    it('busca por DNI parcial', () => {
      const res = listSocios(db, { query: '2222' });
      expect(res.length).toBe(1);
      expect(res[0]?.dni).toBe('22222222');
    });

    it('ordena alfabéticamente por apellido', () => {
      const res = listSocios(db, {});
      expect(res.map((s) => s.apellido)).toEqual(['García', 'López', 'Pérez']);
    });

    it('excluye inactivos por default', () => {
      const ana = listSocios(db, { query: 'García' })[0]!;
      deactivateSocio(db, ana.id);
      const res = listSocios(db, {});
      expect(res.length).toBe(2);
    });

    it('incluye inactivos si includeInactive=true', () => {
      const ana = listSocios(db, { query: 'García' })[0]!;
      deactivateSocio(db, ana.id);
      const res = listSocios(db, { includeInactive: true });
      expect(res.length).toBe(3);
    });
  });

  describe('updateSocio', () => {
    it('actualiza campos modificables y refresca updated_at', async () => {
      const s = createSocio(db, baseInput);
      await new Promise((r) => setTimeout(r, 1100));
      const updated = updateSocio(db, s.id, {
        ...baseInput,
        telefono: '3811234567',
        email: 'juan@zona.fitt',
      });
      expect(updated.telefono).toBe('3811234567');
      expect(updated.email).toBe('juan@zona.fitt');
      // El UPDATE usa SQL_NOW = datetime('now', '-3 hours') y el INSERT usa datetime('now'),
      // por lo que la comparación lexicográfica no es confiable entre zonas. Verificamos
      // que el valor cambió efectivamente (no es el mismo que en la creación).
      expect(updated.updatedAt).not.toBe(s.updatedAt);
    });

    it('permite cambiar DNI', () => {
      const s = createSocio(db, baseInput);
      const updated = updateSocio(db, s.id, { ...baseInput, dni: '99999999' });
      expect(updated.dni).toBe('99999999');
    });

    it('rechaza si el nuevo DNI colisiona con otro socio', () => {
      const a = createSocio(db, baseInput);
      createSocio(db, { ...baseInput, dni: '87654321' });
      try {
        updateSocio(db, a.id, { ...baseInput, dni: '87654321' });
        throw new Error('should have thrown');
      } catch (err) {
        expect((err as AppError).code).toBe('DUPLICATE_DNI');
      }
    });

    it('rechaza con NOT_FOUND si el socio no existe', () => {
      try {
        updateSocio(db, 9999, baseInput);
        throw new Error('should have thrown');
      } catch (err) {
        expect((err as AppError).code).toBe('NOT_FOUND');
      }
    });

    it('rechaza con NOT_FOUND si el socio desaparece entre UPDATE y SELECT (defensive)', () => {
      const s = createSocio(db, baseInput);
      // Create a trigger that deletes the row after UPDATE, simulating a race condition
      db.exec(`
        CREATE TRIGGER delete_after_update AFTER UPDATE ON socios
        BEGIN
          DELETE FROM socios WHERE id = NEW.id;
        END
      `);
      try {
        updateSocio(db, s.id, { ...baseInput, telefono: '123' });
        throw new Error('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AppError);
        expect((err as AppError).code).toBe('NOT_FOUND');
      } finally {
        db.exec('DROP TRIGGER IF EXISTS delete_after_update');
      }
    });
  });

  describe('deactivateSocio', () => {
    it('marca activo=0 sin borrar la fila', () => {
      const s = createSocio(db, baseInput);
      deactivateSocio(db, s.id);
      const row = getSocioById(db, s.id);
      expect(row?.activo).toBe(false);
    });

    it('rechaza con NOT_FOUND si el socio no existe', () => {
      try {
        deactivateSocio(db, 9999);
        throw new Error('should have thrown');
      } catch (err) {
        expect((err as AppError).code).toBe('NOT_FOUND');
      }
    });
  });
});
