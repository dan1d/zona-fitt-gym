import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { Socio, SocioDetail } from '@shared/types/models';
import { socioSchema } from '@shared/schemas/socio';
import {
  createSocio,
  deactivateSocio,
  getSocioById,
  listSocios,
  updateSocio,
} from '../services/socios.service';
import { getSocioDetail } from '../services/socioDetail.service';
import { safe } from './_result';

const idSchema = z.object({ id: z.number().int().positive() });
const listSchema = z.object({
  query: z.string().optional(),
  includeInactive: z.boolean().optional(),
});
const updateSchema = z.object({
  id: z.number().int().positive(),
  data: socioSchema,
});

export interface SociosHandlers {
  'socios:create': (input: unknown) => Promise<Result<Socio>>;
  'socios:update': (input: unknown) => Promise<Result<Socio>>;
  'socios:get': (input: unknown) => Promise<Result<Socio | null>>;
  'socios:list': (input: unknown) => Promise<Result<Socio[]>>;
  'socios:deactivate': (input: unknown) => Promise<Result<undefined>>;
  'socios:detail': (input: unknown) => Promise<Result<SocioDetail | null>>;
}

export function createSociosHandlers(db: Database.Database): SociosHandlers {
  return {
    'socios:create': safe(async (input: unknown) => {
      const data = socioSchema.parse(input);
      return createSocio(db, data);
    }),

    'socios:update': safe(async (input: unknown) => {
      const { id, data } = updateSchema.parse(input);
      return updateSocio(db, id, data);
    }),

    'socios:get': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return getSocioById(db, id);
    }),

    'socios:list': safe(async (input: unknown) => {
      const opts = listSchema.parse(input);
      return listSocios(db, opts);
    }),

    'socios:deactivate': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      deactivateSocio(db, id);
      return undefined;
    }),

    'socios:detail': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return getSocioDetail(db, id);
    }),
  };
}

export function registerSociosIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createSociosHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
