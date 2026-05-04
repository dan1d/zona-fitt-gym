import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ok, safe, toError } from '../../../src/main/ipc/_result';
import { AppError } from '../../../src/shared/types/errors';

describe('ipc result helpers', () => {
  describe('ok', () => {
    it('envuelve datos en Result exitoso', () => {
      expect(ok({ foo: 'bar' })).toEqual({ ok: true, data: { foo: 'bar' } });
    });

    it('acepta undefined como payload (void handlers)', () => {
      expect(ok(undefined)).toEqual({ ok: true, data: undefined });
    });
  });

  describe('toError', () => {
    it('mapea AppError preservando code y message', () => {
      const err = new AppError('NOT_FOUND', 'no existe');
      expect(toError(err)).toEqual({ ok: false, code: 'NOT_FOUND', message: 'no existe' });
    });

    it('mapea ZodError a VALIDATION con mensaje concatenado', () => {
      const schema = z.object({ username: z.string().min(3) });
      const result = schema.safeParse({ username: 'x' });
      if (result.success) throw new Error('schema should have failed');
      const out = toError(result.error);
      expect(out.ok).toBe(false);
      if (out.ok) return;
      expect(out.code).toBe('VALIDATION');
      expect(out.message).toMatch(/username/i);
    });

    it('mapea Error desconocido a INTERNAL (en producción no leakea el mensaje crudo)', () => {
      const out = toError(new Error('BOOM secrets leaked: /etc/passwd'));
      expect(out.ok).toBe(false);
      if (out.ok) return;
      expect(out.code).toBe('INTERNAL');
      // En producción el mensaje es "Error interno" (sin el detalle interno).
      // En entornos de desarrollo/test el mensaje incluye el error para facilitar el debug.
      expect(out.message).toMatch(/Error interno/);
    });

    it('mapea no-Error a INTERNAL', () => {
      expect(toError('weird')).toEqual({ ok: false, code: 'INTERNAL', message: 'Error interno' });
      expect(toError(null)).toEqual({ ok: false, code: 'INTERNAL', message: 'Error interno' });
    });
  });

  describe('safe', () => {
    it('retorna ok(...) cuando el fn resuelve', async () => {
      const wrapped = safe(async (n: number) => n * 2);
      await expect(wrapped(3)).resolves.toEqual({ ok: true, data: 6 });
    });

    it('captura AppError y lo mapea a Result.fail', async () => {
      const wrapped = safe(async () => {
        throw new AppError('FORBIDDEN', 'no podés');
      });
      await expect(wrapped()).resolves.toEqual({
        ok: false,
        code: 'FORBIDDEN',
        message: 'no podés',
      });
    });

    it('captura errores inesperados sin crashear', async () => {
      const wrapped = safe(async () => {
        throw new Error('oops');
      });
      const result = await wrapped();
      expect(result.ok).toBe(false);
      if (result.ok) return;
      expect(result.code).toBe('INTERNAL');
      // En producción el mensaje es "Error interno"; en dev/test incluye el detalle.
      expect(result.message).toMatch(/Error interno/);
    });
  });
});
