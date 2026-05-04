import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import type { Result } from '@shared/types/ipc';
import type { DeudorRow } from '@shared/types/models';
import { listDeudores } from '../services/deudores.service';
import { safe } from './_result';

export interface DeudoresHandlers {
  'deudores:list': (input: unknown) => Promise<Result<DeudorRow[]>>;
}

export function createDeudoresHandlers(db: Database.Database): DeudoresHandlers {
  return {
    'deudores:list': safe(async () => {
      return listDeudores(db);
    }),
  };
}

export function registerDeudoresIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createDeudoresHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
