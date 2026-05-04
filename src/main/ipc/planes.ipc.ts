import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { Plan } from '@shared/types/models';
import {
  createPlan,
  getPlanById,
  listPlanes,
  togglePlanActive,
  updatePlan,
} from '../services/planes.service';
import { safe } from './_result';

const idSchema = z.object({ id: z.number().int().positive() });
const listSchema = z.object({ includeInactive: z.boolean().optional() });
const planInputSchema = z.object({
  nombre: z.string().trim().min(1, 'Requerido'),
  duracionDias: z.number().int().positive(),
  precio: z.number().nonnegative(),
});
const updateSchema = z.object({
  id: z.number().int().positive(),
  data: planInputSchema,
});

export interface PlanesHandlers {
  'planes:list': (input: unknown) => Promise<Result<Plan[]>>;
  'planes:get': (input: unknown) => Promise<Result<Plan | null>>;
  'planes:create': (input: unknown) => Promise<Result<Plan>>;
  'planes:update': (input: unknown) => Promise<Result<Plan>>;
  'planes:toggleActive': (input: unknown) => Promise<Result<Plan>>;
}

export function createPlanesHandlers(db: Database.Database): PlanesHandlers {
  return {
    'planes:list': safe(async (input: unknown) => {
      const opts = listSchema.parse(input ?? {});
      return listPlanes(db, opts);
    }),
    'planes:get': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return getPlanById(db, id);
    }),
    'planes:create': safe(async (input: unknown) => {
      const data = planInputSchema.parse(input);
      return createPlan(db, data);
    }),
    'planes:update': safe(async (input: unknown) => {
      const { id, data } = updateSchema.parse(input);
      return updatePlan(db, id, data);
    }),
    'planes:toggleActive': safe(async (input: unknown) => {
      const { id } = idSchema.parse(input);
      return togglePlanActive(db, id);
    }),
  };
}

export function registerPlanesIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createPlanesHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
