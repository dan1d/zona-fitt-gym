import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import { getSetting, setSetting, getGracePeriodDias } from '../services/settings.service';
import { safe } from './_result';

export interface SettingsHandlers {
  'settings:get': (input: unknown) => Promise<Result<string | null>>;
  'settings:set': (input: unknown) => Promise<Result<undefined>>;
  'settings:getGracePeriod': (input: unknown) => Promise<Result<number>>;
}

const getSchema = z.object({ key: z.string().min(1) });
const setSchema = z.object({ key: z.string().min(1), value: z.string() });

export function createSettingsHandlers(db: Database.Database): SettingsHandlers {
  return {
    'settings:get': safe(async (input: unknown) => {
      const { key } = getSchema.parse(input);
      return getSetting(db, key);
    }),
    'settings:set': safe(async (input: unknown) => {
      const { key, value } = setSchema.parse(input);
      setSetting(db, key, value);
      return undefined;
    }),
    'settings:getGracePeriod': safe(async () => {
      return getGracePeriodDias(db);
    }),
  };
}

export function registerSettingsIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createSettingsHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
