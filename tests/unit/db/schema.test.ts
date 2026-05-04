import type Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeTestDb } from '../../helpers/testDb';

/**
 * Las constraints viven en la DB además del service — defensa en profundidad.
 * Estos tests garantizan que SQLite rechaza valores inválidos incluso si un
 * service se equivoca o alguien usa raw SQL.
 */
describe('schema v1 — constraints', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = makeTestDb();
  });

  afterEach(() => {
    db.close();
  });

  describe('usuarios', () => {
    function insertUsuario(rol: string) {
      db.prepare('INSERT INTO usuarios (username, password_hash, rol) VALUES (?, ?, ?)').run(
        `u_${Math.random()}`,
        'hash',
        rol,
      );
    }

    it('acepta rol "admin"', () => {
      expect(() => insertUsuario('admin')).not.toThrow();
    });

    it('acepta rol "recepcionista"', () => {
      expect(() => insertUsuario('recepcionista')).not.toThrow();
    });

    it('rechaza roles desconocidos', () => {
      expect(() => insertUsuario('superadmin')).toThrow(/CHECK constraint/);
    });

    it('rechaza username duplicado', () => {
      db.prepare('INSERT INTO usuarios (username, password_hash, rol) VALUES (?, ?, ?)').run(
        'duplicado',
        'h',
        'admin',
      );
      expect(() =>
        db
          .prepare('INSERT INTO usuarios (username, password_hash, rol) VALUES (?, ?, ?)')
          .run('duplicado', 'h2', 'admin'),
      ).toThrow(/UNIQUE constraint/);
    });
  });

  describe('socios', () => {
    function insertSocio(dni: string) {
      db.prepare('INSERT INTO socios (nombre, apellido, dni) VALUES (?, ?, ?)').run(
        'Juan',
        'Pérez',
        dni,
      );
    }

    it('rechaza DNI duplicado', () => {
      insertSocio('12345678');
      expect(() => insertSocio('12345678')).toThrow(/UNIQUE constraint/);
    });

    it('defaultea activo = 1', () => {
      insertSocio('11111111');
      const row = db.prepare('SELECT activo FROM socios WHERE dni = ?').get('11111111') as {
        activo: number;
      };
      expect(row.activo).toBe(1);
    });
  });

  describe('planes', () => {
    function insertPlan(duracion: number, precio: number) {
      db.prepare('INSERT INTO planes (nombre, duracion_dias, precio) VALUES (?, ?, ?)').run(
        'Test',
        duracion,
        precio,
      );
    }

    it('rechaza duracion_dias = 0', () => {
      expect(() => insertPlan(0, 1000)).toThrow(/CHECK constraint/);
    });

    it('rechaza duracion_dias negativa', () => {
      expect(() => insertPlan(-5, 1000)).toThrow(/CHECK constraint/);
    });

    it('rechaza precio negativo', () => {
      expect(() => insertPlan(30, -100)).toThrow(/CHECK constraint/);
    });

    it('acepta precio 0 (membresías promocionales)', () => {
      expect(() => insertPlan(30, 0)).not.toThrow();
    });
  });

  describe('foreign keys', () => {
    function seedSocioYPlan(): { socioId: number; planId: number } {
      const socio = db
        .prepare('INSERT INTO socios (nombre, apellido, dni) VALUES (?, ?, ?) RETURNING id')
        .get('Juan', 'Pérez', '12345678') as { id: number };
      const plan = db
        .prepare('INSERT INTO planes (nombre, duracion_dias, precio) VALUES (?, ?, ?) RETURNING id')
        .get('Mensual', 30, 10000) as { id: number };
      return { socioId: socio.id, planId: plan.id };
    }

    it('rechaza membresia con socio_id inexistente', () => {
      const { planId } = seedSocioYPlan();
      expect(() =>
        db
          .prepare(
            'INSERT INTO membresias (socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado) VALUES (?, ?, ?, ?, ?)',
          )
          .run(9999, planId, '2026-01-01', '2026-02-01', 10000),
      ).toThrow(/FOREIGN KEY/);
    });

    it('borra membresías en cascada al borrar socio', () => {
      const { socioId, planId } = seedSocioYPlan();
      db.prepare(
        'INSERT INTO membresias (socio_id, plan_id, fecha_inicio, fecha_vencimiento, precio_pagado) VALUES (?, ?, ?, ?, ?)',
      ).run(socioId, planId, '2026-01-01', '2026-02-01', 10000);

      db.prepare('DELETE FROM socios WHERE id = ?').run(socioId);

      const rows = db.prepare('SELECT COUNT(*) AS n FROM membresias').get() as { n: number };
      expect(rows.n).toBe(0);
    });

    it('borra ingresos en cascada al borrar socio', () => {
      const { socioId } = seedSocioYPlan();
      db.prepare('INSERT INTO ingresos (socio_id, metodo) VALUES (?, ?)').run(socioId, 'manual');

      db.prepare('DELETE FROM socios WHERE id = ?').run(socioId);

      const rows = db.prepare('SELECT COUNT(*) AS n FROM ingresos').get() as { n: number };
      expect(rows.n).toBe(0);
    });
  });

  describe('ingresos', () => {
    function insertIngreso(metodo: string) {
      const socio = db
        .prepare('INSERT INTO socios (nombre, apellido, dni) VALUES (?, ?, ?) RETURNING id')
        .get('A', 'B', '99999999') as { id: number };
      db.prepare('INSERT INTO ingresos (socio_id, metodo) VALUES (?, ?)').run(socio.id, metodo);
    }

    it.each(['manual', 'dni', 'fingerprint'])('acepta método "%s"', (metodo) => {
      expect(() => insertIngreso(metodo)).not.toThrow();
    });

    it('rechaza método desconocido', () => {
      expect(() => insertIngreso('magic')).toThrow(/CHECK constraint/);
    });
  });
});
