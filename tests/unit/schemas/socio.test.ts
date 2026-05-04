import { describe, expect, it } from 'vitest';
import { socioSchema } from '../../../src/shared/schemas/socio';

/**
 * Dual-layer: el form usa esto con zodResolver y el service lo re-valida antes
 * de tocar SQL. Única fuente de verdad para validar un Socio.
 */
describe('socioSchema', () => {
  const valid = {
    nombre: 'Juan',
    apellido: 'Pérez',
    dni: '12345678',
  };

  it('acepta el mínimo (nombre + apellido + dni)', () => {
    const res = socioSchema.safeParse(valid);
    expect(res.success).toBe(true);
  });

  it('acepta campos opcionales válidos', () => {
    const res = socioSchema.safeParse({
      ...valid,
      telefono: '+54 9 381 1234567',
      email: 'juan@example.com',
      fechaNacimiento: '1990-05-15',
      observaciones: 'Alérgico al polen',
    });
    expect(res.success).toBe(true);
  });

  describe('nombre / apellido', () => {
    it('rechaza nombre vacío', () => {
      const res = socioSchema.safeParse({ ...valid, nombre: '' });
      expect(res.success).toBe(false);
    });

    it('rechaza apellido solo espacios', () => {
      const res = socioSchema.safeParse({ ...valid, apellido: '   ' });
      expect(res.success).toBe(false);
    });

    it('trimea nombre y apellido', () => {
      const res = socioSchema.safeParse({ ...valid, nombre: '  Juan  ', apellido: '  Pérez  ' });
      expect(res.success).toBe(true);
      if (res.success) {
        expect(res.data.nombre).toBe('Juan');
        expect(res.data.apellido).toBe('Pérez');
      }
    });
  });

  describe('dni', () => {
    it('rechaza DNI con letras', () => {
      const res = socioSchema.safeParse({ ...valid, dni: '12A45678' });
      expect(res.success).toBe(false);
    });

    it('rechaza DNI con menos de 7 dígitos', () => {
      const res = socioSchema.safeParse({ ...valid, dni: '123456' });
      expect(res.success).toBe(false);
    });

    it('rechaza DNI con más de 9 dígitos', () => {
      const res = socioSchema.safeParse({ ...valid, dni: '1234567890' });
      expect(res.success).toBe(false);
    });

    it('acepta DNI de 7, 8 y 9 dígitos', () => {
      for (const dni of ['1234567', '12345678', '123456789']) {
        expect(socioSchema.safeParse({ ...valid, dni }).success).toBe(true);
      }
    });

    it('quita puntos del DNI (1.234.567 → 1234567)', () => {
      const res = socioSchema.safeParse({ ...valid, dni: '12.345.678' });
      expect(res.success).toBe(true);
      if (res.success) expect(res.data.dni).toBe('12345678');
    });
  });

  describe('email', () => {
    it('acepta email válido', () => {
      expect(socioSchema.safeParse({ ...valid, email: 'a@b.com' }).success).toBe(true);
    });

    it('rechaza email mal formado', () => {
      expect(socioSchema.safeParse({ ...valid, email: 'no-es-email' }).success).toBe(false);
    });

    it('trata string vacío como null (campo opcional)', () => {
      const res = socioSchema.safeParse({ ...valid, email: '' });
      expect(res.success).toBe(true);
      if (res.success) expect(res.data.email).toBeNull();
    });
  });

  describe('fechaNacimiento', () => {
    it('acepta ISO date válido', () => {
      expect(socioSchema.safeParse({ ...valid, fechaNacimiento: '1990-05-15' }).success).toBe(true);
    });

    it('rechaza formato inválido', () => {
      expect(socioSchema.safeParse({ ...valid, fechaNacimiento: '15/05/1990' }).success).toBe(
        false,
      );
    });

    it('rechaza fecha inexistente', () => {
      expect(socioSchema.safeParse({ ...valid, fechaNacimiento: '1990-02-30' }).success).toBe(
        false,
      );
    });

    it('string vacío → null', () => {
      const res = socioSchema.safeParse({ ...valid, fechaNacimiento: '' });
      expect(res.success).toBe(true);
      if (res.success) expect(res.data.fechaNacimiento).toBeNull();
    });
  });
});
