import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { CheckMembresiaResult, Ingreso, IngresoConSocio } from '@shared/types/models';
import { checkMembresiaSchema, registrarIngresoSchema } from '@shared/schemas/ingreso';
import { checkMembresia, listIngresosHoy, registrarIngreso } from '../services/ingresos.service';
import { safe } from './_result';

export interface IngresosHandlers {
  'ingresos:checkStatus': (input: unknown) => Promise<Result<CheckMembresiaResult>>;
  'ingresos:registrar': (input: unknown) => Promise<Result<Ingreso>>;
  'ingresos:listHoy': (input: unknown) => Promise<Result<IngresoConSocio[]>>;
}

const listHoySchema = z.undefined().or(z.object({}).optional());

export function createIngresosHandlers(db: Database.Database): IngresosHandlers {
  return {
    'ingresos:checkStatus': safe(async (input: unknown) => {
      const { socioId } = checkMembresiaSchema.parse(input);
      return checkMembresia(db, socioId);
    }),
    'ingresos:registrar': safe(async (input: unknown) => {
      const data = registrarIngresoSchema.parse(input);
      return registrarIngreso(db, data);
    }),
    'ingresos:listHoy': safe(async (input: unknown) => {
      listHoySchema.parse(input);
      return listIngresosHoy(db);
    }),
  };
}

export function registerIngresosIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createIngresosHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
