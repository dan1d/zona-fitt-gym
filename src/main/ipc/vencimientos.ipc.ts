import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import type { Result } from '@shared/types/ipc';
import type { VencimientoRow } from '@shared/types/models';
import { listVencimientosSchema } from '@shared/schemas/membresia';
import { listVencimientos } from '../services/vencimientos.service';
import { safe } from './_result';

export interface VencimientosHandlers {
  'vencimientos:list': (input: unknown) => Promise<Result<VencimientoRow[]>>;
}

export function createVencimientosHandlers(db: Database.Database): VencimientosHandlers {
  return {
    'vencimientos:list': safe(async (input: unknown) => {
      const opts = listVencimientosSchema.parse(input ?? {});
      return listVencimientos(db, opts);
    }),
  };
}

export function registerVencimientosIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createVencimientosHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
