import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { WrappedHighlights } from '@shared/types/models';
import { getWrappedHighlights } from '../services/wrapped.service';
import { safe } from './_result';

const wrappedSchema = z.object({ anio: z.number().int().min(2020).max(2099) });

export interface WrappedHandlers {
  'wrapped:highlights': (input: unknown) => Promise<Result<WrappedHighlights>>;
}

export function createWrappedHandlers(db: Database.Database): WrappedHandlers {
  return {
    'wrapped:highlights': safe(async (input: unknown) => {
      const data = wrappedSchema.parse(input);
      return getWrappedHighlights(db, data);
    }),
  };
}

export function registerWrappedIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createWrappedHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
