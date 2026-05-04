import { z } from 'zod';

/**
 * Validaciones de input para membresías. Usadas por el IPC layer.
 * El dominio: fechaInicio es ISO YYYY-MM-DD (si falta, el service usa hoy).
 * precioPagado >= 0; plan/socio tienen que existir (lo chequea el service).
 */

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato YYYY-MM-DD')
  .refine(
    (s) => {
      const d = new Date(`${s}T00:00:00Z`);
      return !isNaN(d.getTime()) && s === d.toISOString().slice(0, 10);
    },
    { message: 'Fecha inválida' },
  );

const metodoPagoSchema = z.enum(['efectivo', 'transferencia', 'otro']).default('efectivo');

export const createMembresiaSchema = z.object({
  socioId: z.number().int().positive(),
  planId: z.number().int().positive(),
  fechaInicio: isoDate.optional(),
  precioPagado: z.number().nonnegative(),
  metodoPago: metodoPagoSchema.optional(),
  cuotasPactadas: z.number().int().min(1).max(3).default(1).optional(),
  fechaLimitePago: isoDate.optional(),
});
export type CreateMembresiaInput = z.infer<typeof createMembresiaSchema>;

export const renovarMembresiaSchema = z.object({
  socioId: z.number().int().positive(),
  planId: z.number().int().positive(),
  precioPagado: z.number().nonnegative(),
  metodoPago: metodoPagoSchema.optional(),
  cuotasPactadas: z.number().int().min(1).max(3).default(1).optional(),
  fechaLimitePago: isoDate.optional(),
});
export type RenovarMembresiaInput = z.infer<typeof renovarMembresiaSchema>;

export const listVencimientosSchema = z.object({
  horizonteDias: z.number().int().min(0).max(365).default(7),
});
export type ListVencimientosInput = z.infer<typeof listVencimientosSchema>;
