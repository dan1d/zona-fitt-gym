import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { SorteoConGanador, SorteoParticipante } from '@shared/types/models';
import {
  createSorteo,
  listSorteos,
  getSorteoById,
  getEligibleParticipants,
  runSorteo,
  cancelSorteo,
} from '../services/sorteos.service';
import { safe } from './_result';

const tipoPremioEnum = z.enum([
  'membresia-gratis',
  'descuento',
  'bonificacion-mes',
  'producto',
  'custom',
]);
const canalEnum = z.enum(['tiktok', 'whatsapp', 'instagram', 'presencial']);

const createSchema = z.object({
  nombre: z.string().min(1),
  tipoPremio: tipoPremioEnum,
  canal: canalEnum,
  config: z.record(z.unknown()),
});

const listSchema = z
  .object({
    estado: z.string().optional(),
  })
  .optional();

const idSchema = z.object({ id: z.number().int().positive() });

export interface SorteosHandlers {
  'sorteos:create': (input: unknown) => Promise<Result<SorteoConGanador>>;
  'sorteos:list': (input: unknown) => Promise<Result<SorteoConGanador[]>>;
  'sorteos:get': (input: unknown) => Promise<Result<SorteoConGanador | null>>;
  'sorteos:eligible': () => Promise<Result<SorteoParticipante[]>>;
  'sorteos:run': (input: unknown) => Promise<Result<SorteoConGanador>>;
  'sorteos:cancel': (input: unknown) => Promise<Result<SorteoConGanador>>;
}

export function createSorteosHandlers(db: Database.Database): SorteosHandlers {
  return {
    'sorteos:create': safe(async (input: unknown) => {
      const data = createSchema.parse(input);
      return createSorteo(db, data as Parameters<typeof createSorteo>[1]);
    }),
    'sorteos:list': safe(async (input: unknown) => {
      const data = listSchema.parse(input);
      return listSorteos(db, data as Parameters<typeof listSorteos>[1]);
    }),
    'sorteos:get': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return getSorteoById(db, id);
    }),
    'sorteos:eligible': safe(async () => {
      return getEligibleParticipants(db);
    }),
    'sorteos:run': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return runSorteo(db, id);
    }),
    'sorteos:cancel': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return cancelSorteo(db, id);
    }),
  };
}

export function registerSorteosIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createSorteosHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
