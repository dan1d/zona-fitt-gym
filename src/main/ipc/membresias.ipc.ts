import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { Membresia } from '@shared/types/models';
import { createMembresiaSchema, renovarMembresiaSchema } from '@shared/schemas/membresia';
import {
  createMembresia,
  getCurrentMembresia,
  getMembresiasHistory,
  renovarMembresia,
} from '../services/membresias.service';
import { safe } from './_result';

const socioIdSchema = z.object({ socioId: z.number().int().positive() });

export interface MembresiasHandlers {
  'membresias:create': (input: unknown) => Promise<Result<Membresia>>;
  'membresias:renovar': (input: unknown) => Promise<Result<Membresia>>;
  'membresias:getCurrent': (input: unknown) => Promise<Result<Membresia | null>>;
  'membresias:history': (input: unknown) => Promise<Result<Membresia[]>>;
}

export function createMembresiasHandlers(db: Database.Database): MembresiasHandlers {
  return {
    'membresias:create': safe(async (input: unknown) => {
      const data = createMembresiaSchema.parse(input);
      return createMembresia(db, data);
    }),
    'membresias:renovar': safe(async (input: unknown) => {
      const data = renovarMembresiaSchema.parse(input);
      return renovarMembresia(db, data);
    }),
    'membresias:getCurrent': safe(async (input: unknown) => {
      const { socioId } = socioIdSchema.parse(input);
      return getCurrentMembresia(db, socioId);
    }),
    'membresias:history': safe(async (input: unknown) => {
      const { socioId } = socioIdSchema.parse(input);
      return getMembresiasHistory(db, socioId);
    }),
  };
}

export function registerMembresiasIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createMembresiasHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
