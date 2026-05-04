import { z } from 'zod';

export const createPagoSchema = z.object({
  membresiaId: z.number().int().positive(),
  monto: z.number().positive(),
  metodoPago: z.enum(['efectivo', 'transferencia', 'otro']).default('efectivo').optional(),
  nota: z.string().max(500).optional(),
});
export type CreatePagoInput = z.infer<typeof createPagoSchema>;
