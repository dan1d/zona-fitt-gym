import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { Pago } from '@shared/types/models';
import { createPagoSchema } from '@shared/schemas/pago';
import { createPago, getPagosByMembresia } from '../services/pagos.service';
import { safe } from './_result';

const membresiaIdSchema = z.object({ membresiaId: z.number().int().positive() });

export interface PagosHandlers {
  'pagos:create': (input: unknown) => Promise<Result<Pago>>;
  'pagos:byMembresia': (input: unknown) => Promise<Result<Pago[]>>;
}

export function createPagosHandlers(db: Database.Database): PagosHandlers {
  return {
    'pagos:create': safe(async (input: unknown) => {
      const data = createPagoSchema.parse(input);
      return createPago(db, data);
    }),
    'pagos:byMembresia': safe(async (input: unknown) => {
      const { membresiaId } = membresiaIdSchema.parse(input);
      return getPagosByMembresia(db, membresiaId);
    }),
  };
}

export function registerPagosIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createPagosHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
