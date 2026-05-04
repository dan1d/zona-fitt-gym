import { z } from 'zod';

export const registrarIngresoSchema = z.object({
  socioId: z.number().int().positive(),
  metodo: z.enum(['manual', 'dni', 'fingerprint']),
  registradoPorUsuarioId: z.number().int().positive().nullable().optional(),
  /**
   * Si true, permite registrar aunque la membresía esté vencida (queda en log).
   * Solo admin debería poder hacerlo; la UI lo pide con confirmación explícita.
   */
  forzar: z.boolean().optional(),
});
export type RegistrarIngresoInput = z.infer<typeof registrarIngresoSchema>;

export const checkMembresiaSchema = z.object({
  socioId: z.number().int().positive(),
});
export type CheckMembresiaInput = z.infer<typeof checkMembresiaSchema>;
