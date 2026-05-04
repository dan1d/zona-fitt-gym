import { ZodError } from 'zod';
import { AppError } from '@shared/types/errors';
import type { Result } from '@shared/types/ipc';

/**
 * Helpers de normalización main→renderer. Todo lo que sale a IPC pasa por acá.
 * Los errores internos nunca exponen el mensaje crudo (evita leaks de paths,
 * queries SQL, stack traces) — se normalizan a "Error interno" con code INTERNAL.
 */

export function ok<T>(data: T): Result<T> {
  return { ok: true, data };
}

export function toError(err: unknown): Extract<Result<never>, { ok: false }> {
  if (err instanceof AppError) {
    return { ok: false, code: err.code, message: err.message };
  }
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return { ok: false, code: 'VALIDATION', message };
  }
  const msg =
    process.env.NODE_ENV !== 'production' && err instanceof Error
      ? `Error interno: ${err.message}`
      : 'Error interno';
  return { ok: false, code: 'INTERNAL', message: msg };
}

/**
 * Envuelve un handler async. Garantiza que nunca propague una excepción — todo
 * se traduce a Result<T>. Preserva la firma de argumentos del handler.
 */
export function safe<Args extends unknown[], T>(
  fn: (...args: Args) => Promise<T>,
): (...args: Args) => Promise<Result<T>> {
  return async (...args: Args) => {
    try {
      const data = await fn(...args);
      return ok(data);
    } catch (err) {
      if (!(err instanceof AppError) && !(err instanceof ZodError)) {
        console.error('[IPC] Unexpected error:', err);
      }
      return toError(err);
    }
  };
}
