import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Database from 'better-sqlite3';
import { makeTestDb } from '../../helpers/testDb';
import { createSocio } from '../../../src/main/services/socios.service';
import { listPlanes } from '../../../src/main/services/planes.service';
import { createMembresia } from '../../../src/main/services/membresias.service';
import {
  createSorteo,
  getSorteoById,
  listSorteos,
  getEligibleParticipants,
  runSorteo,
  cancelSorteo,
} from '../../../src/main/services/sorteos.service';

describe('sorteosService', () => {
  let db: Database.Database;
  let planMensualId: number;

  function crearSocio(dni: string, nombre = 'Test', apellido = 'Pérez') {
    return createSocio(db, {
      nombre,
      apellido,
      dni,
      telefono: null,
      email: null,
      fechaNacimiento: null,
      observaciones: null,
    });
  }

  function crearSocioConMembresia(
    dni: string,
    opts?: { fechaInicio?: string; precioPagado?: number; nombre?: string; apellido?: string },
  ) {
    const s = crearSocio(dni, opts?.nombre ?? 'Test', opts?.apellido ?? 'Pérez');
    createMembresia(db, {
      socioId: s.id,
      planId: planMensualId,
      fechaInicio: opts?.fechaInicio ?? '2026-04-01',
      precioPagado: opts?.precioPagado ?? 15000,
    });
    return s;
  }

  beforeEach(() => {
    db = makeTestDb();
    planMensualId = listPlanes(db).find((p) => p.nombre === 'Mensual')!.id;
  });

  afterEach(() => {
    db.close();
  });

  describe('createSorteo', () => {
    it('crea un sorteo en estado activo', () => {
      const s = createSorteo(db, {
        nombre: 'Sorteo TikTok',
        tipoPremio: 'membresia-gratis',
        canal: 'tiktok',
        config: { tipo: 'membresia-gratis', planId: planMensualId },
      });
      expect(s.nombre).toBe('Sorteo TikTok');
      expect(s.estado).toBe('activo');
      expect(s.tipoPremio).toBe('membresia-gratis');
      expect(s.canal).toBe('tiktok');
      expect(s.config).toEqual({ tipo: 'membresia-gratis', planId: planMensualId });
      expect(s.ganadorSocioId).toBeNull();
      expect(s.ganadorNombre).toBeNull();
      expect(s.ganadorApellido).toBeNull();
      expect(s.participantes).toBe(0);
    });

    it('rechaza nombre vacío', () => {
      expect(() =>
        createSorteo(db, {
          nombre: '  ',
          tipoPremio: 'descuento',
          canal: 'whatsapp',
          config: { tipo: 'descuento', porcentaje: 20 },
        }),
      ).toThrow('nombre del sorteo es obligatorio');
    });

    it('crea sorteo con config descuento', () => {
      const s = createSorteo(db, {
        nombre: 'Descuento IG',
        tipoPremio: 'descuento',
        canal: 'instagram',
        config: { tipo: 'descuento', porcentaje: 15 },
      });
      expect(s.config).toEqual({ tipo: 'descuento', porcentaje: 15 });
      expect(s.canal).toBe('instagram');
    });

    it('crea sorteo con config producto', () => {
      const s = createSorteo(db, {
        nombre: 'Sorteo Remera',
        tipoPremio: 'producto',
        canal: 'presencial',
        config: { tipo: 'producto', descripcion: 'Remera oficial' },
      });
      expect(s.config).toEqual({ tipo: 'producto', descripcion: 'Remera oficial' });
    });

    it('crea sorteo con config custom', () => {
      const s = createSorteo(db, {
        nombre: 'Sorteo Custom',
        tipoPremio: 'custom',
        canal: 'whatsapp',
        config: { tipo: 'custom', descripcion: 'Clase gratis con profe' },
      });
      expect(s.config).toEqual({ tipo: 'custom', descripcion: 'Clase gratis con profe' });
    });

    it('crea sorteo con config bonificacion-mes', () => {
      const s = createSorteo(db, {
        nombre: 'Bonificación',
        tipoPremio: 'bonificacion-mes',
        canal: 'tiktok',
        config: { tipo: 'bonificacion-mes', planId: planMensualId },
      });
      expect(s.config).toEqual({ tipo: 'bonificacion-mes', planId: planMensualId });
    });
  });

  describe('getSorteoById', () => {
    it('devuelve null si no existe', () => {
      expect(getSorteoById(db, 9999)).toBeNull();
    });

    it('devuelve sorteo existente', () => {
      const created = createSorteo(db, {
        nombre: 'Test',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      const found = getSorteoById(db, created.id);
      expect(found).not.toBeNull();
      expect(found!.nombre).toBe('Test');
    });
  });

  describe('listSorteos', () => {
    it('devuelve array vacío sin sorteos', () => {
      expect(listSorteos(db)).toEqual([]);
    });

    it('devuelve todos los sorteos con filtro vacío (sin estado)', () => {
      createSorteo(db, {
        nombre: 'Z',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 5 },
      });
      // Pass an empty filters object — exercises the `filters?.estado` falsy branch
      expect(listSorteos(db, {})).toHaveLength(1);
    });

    it('devuelve todos los sorteos sin filtro', () => {
      createSorteo(db, {
        nombre: 'A',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      createSorteo(db, {
        nombre: 'B',
        tipoPremio: 'producto',
        canal: 'whatsapp',
        config: { tipo: 'producto', descripcion: 'X' },
      });
      expect(listSorteos(db)).toHaveLength(2);
    });

    it('filtra por estado', () => {
      const s = createSorteo(db, {
        nombre: 'A',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      cancelSorteo(db, s.id);
      createSorteo(db, {
        nombre: 'B',
        tipoPremio: 'producto',
        canal: 'tiktok',
        config: { tipo: 'producto', descripcion: 'X' },
      });

      expect(listSorteos(db, { estado: 'activo' })).toHaveLength(1);
      expect(listSorteos(db, { estado: 'cancelado' })).toHaveLength(1);
      expect(listSorteos(db, { estado: 'finalizado' })).toHaveLength(0);
    });
  });

  describe('getEligibleParticipants', () => {
    it('devuelve solo socios con membresía vigente y sin deuda', () => {
      crearSocioConMembresia('30000001', { nombre: 'Vigente', apellido: 'OK' });

      crearSocioConMembresia('30000002', {
        nombre: 'Vencido',
        apellido: 'No',
        fechaInicio: '2026-02-01',
      });

      crearSocioConMembresia('30000003', {
        nombre: 'Deudor',
        apellido: 'No',
        precioPagado: 5000,
      });

      const eligible = getEligibleParticipants(db);
      expect(eligible).toHaveLength(1);
      expect(eligible[0]!.nombre).toBe('Vigente');
      expect(eligible[0]!.planNombre).toBe('Mensual');
    });

    it('devuelve array vacío sin socios', () => {
      expect(getEligibleParticipants(db)).toEqual([]);
    });

    it('excluye socios inactivos', () => {
      const s = crearSocioConMembresia('30000004');
      db.prepare('UPDATE socios SET activo = 0 WHERE id = ?').run(s.id);
      expect(getEligibleParticipants(db)).toEqual([]);
    });
  });

  describe('runSorteo', () => {
    it('selecciona un ganador y cambia estado a finalizado', () => {
      crearSocioConMembresia('30000001', { nombre: 'Ana', apellido: 'López' });

      const sorteo = createSorteo(db, {
        nombre: 'Sorteo Test',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 20 },
      });

      const result = runSorteo(db, sorteo.id);
      expect(result.estado).toBe('finalizado');
      expect(result.ganadorSocioId).not.toBeNull();
      expect(result.ganadorNombre).toBe('Ana');
      expect(result.ganadorApellido).toBe('López');
      expect(result.participantes).toBe(1);
      expect(result.fechaSorteo).not.toBeNull();
    });

    it('aplica membresia-gratis al ganador', () => {
      const s = crearSocioConMembresia('30000001');

      const sorteo = createSorteo(db, {
        nombre: 'Membresia Gratis',
        tipoPremio: 'membresia-gratis',
        canal: 'tiktok',
        config: { tipo: 'membresia-gratis', planId: planMensualId },
      });

      runSorteo(db, sorteo.id);

      const membresias = db
        .prepare('SELECT * FROM membresias WHERE socio_id = ? ORDER BY id DESC')
        .all(s.id) as { precio_pagado: number; metodo_pago: string }[];
      expect(membresias).toHaveLength(2);
      expect(membresias[0]!.precio_pagado).toBe(0);
      expect(membresias[0]!.metodo_pago).toBe('otro');
    });

    it('aplica bonificacion-mes al ganador', () => {
      const s = crearSocioConMembresia('30000001');

      const sorteo = createSorteo(db, {
        nombre: 'Bonificación',
        tipoPremio: 'bonificacion-mes',
        canal: 'whatsapp',
        config: { tipo: 'bonificacion-mes', planId: planMensualId },
      });

      runSorteo(db, sorteo.id);

      const membresias = db
        .prepare('SELECT * FROM membresias WHERE socio_id = ? ORDER BY id DESC')
        .all(s.id) as { precio_pagado: number }[];
      expect(membresias).toHaveLength(2);
      expect(membresias[0]!.precio_pagado).toBe(0);
    });

    it('descuento no crea membresía extra', () => {
      const s = crearSocioConMembresia('30000001');

      const sorteo = createSorteo(db, {
        nombre: 'Descuento',
        tipoPremio: 'descuento',
        canal: 'instagram',
        config: { tipo: 'descuento', porcentaje: 50 },
      });

      runSorteo(db, sorteo.id);

      const membresias = db
        .prepare('SELECT COUNT(*) AS n FROM membresias WHERE socio_id = ?')
        .get(s.id) as { n: number };
      expect(membresias.n).toBe(1);
    });

    it('producto no crea membresía extra', () => {
      const s = crearSocioConMembresia('30000001');

      const sorteo = createSorteo(db, {
        nombre: 'Producto',
        tipoPremio: 'producto',
        canal: 'presencial',
        config: { tipo: 'producto', descripcion: 'Shaker' },
      });

      runSorteo(db, sorteo.id);

      const membresias = db
        .prepare('SELECT COUNT(*) AS n FROM membresias WHERE socio_id = ?')
        .get(s.id) as { n: number };
      expect(membresias.n).toBe(1);
    });

    it('custom no crea membresía extra', () => {
      const s = crearSocioConMembresia('30000001');

      const sorteo = createSorteo(db, {
        nombre: 'Custom',
        tipoPremio: 'custom',
        canal: 'whatsapp',
        config: { tipo: 'custom', descripcion: 'Clase especial' },
      });

      runSorteo(db, sorteo.id);

      const membresias = db
        .prepare('SELECT COUNT(*) AS n FROM membresias WHERE socio_id = ?')
        .get(s.id) as { n: number };
      expect(membresias.n).toBe(1);
    });

    it('falla si sorteo no existe', () => {
      expect(() => runSorteo(db, 9999)).toThrow('no existe');
    });

    it('falla si sorteo no está activo', () => {
      const sorteo = createSorteo(db, {
        nombre: 'X',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      cancelSorteo(db, sorteo.id);
      expect(() => runSorteo(db, sorteo.id)).toThrow('estado activo');
    });

    it('falla si no hay participantes elegibles', () => {
      const sorteo = createSorteo(db, {
        nombre: 'X',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      expect(() => runSorteo(db, sorteo.id)).toThrow('No hay socios elegibles');
    });

    it('con múltiples participantes selecciona uno', () => {
      crearSocioConMembresia('30000001', { nombre: 'A', apellido: 'A' });
      crearSocioConMembresia('30000002', { nombre: 'B', apellido: 'B' });
      crearSocioConMembresia('30000003', { nombre: 'C', apellido: 'C' });

      const sorteo = createSorteo(db, {
        nombre: 'Multi',
        tipoPremio: 'producto',
        canal: 'presencial',
        config: { tipo: 'producto', descripcion: 'Premio' },
      });

      const result = runSorteo(db, sorteo.id);
      expect(result.participantes).toBe(3);
      expect(result.ganadorSocioId).not.toBeNull();
      expect(result.ganadorNombre).toBeTruthy();
    });
  });

  describe('cancelSorteo', () => {
    it('cambia estado a cancelado', () => {
      const sorteo = createSorteo(db, {
        nombre: 'X',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      const result = cancelSorteo(db, sorteo.id);
      expect(result.estado).toBe('cancelado');
    });

    it('falla si sorteo no existe', () => {
      expect(() => cancelSorteo(db, 9999)).toThrow('no existe');
    });

    it('falla si sorteo ya finalizado', () => {
      crearSocioConMembresia('30000001');
      const sorteo = createSorteo(db, {
        nombre: 'X',
        tipoPremio: 'descuento',
        canal: 'tiktok',
        config: { tipo: 'descuento', porcentaje: 10 },
      });
      runSorteo(db, sorteo.id);
      expect(() => cancelSorteo(db, sorteo.id)).toThrow('ya finalizado');
    });
  });
});
