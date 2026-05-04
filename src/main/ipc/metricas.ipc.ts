import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { DashboardKPIs } from '@shared/types/models';
import { dashboardKPIs } from '../services/metricas.service';
import { safe } from './_result';

// `hoy` opcional — útil para tests E2E. En producción el service usa el reloj.
const dashboardSchema = z.undefined().or(
  z
    .object({
      hoy: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .optional(),
    })
    .optional(),
);

export interface MetricasHandlers {
  'metricas:dashboard': (input: unknown) => Promise<Result<DashboardKPIs>>;
}

export function createMetricasHandlers(db: Database.Database): MetricasHandlers {
  return {
    'metricas:dashboard': safe(async (input: unknown) => {
      const parsed = dashboardSchema.parse(input);
      return dashboardKPIs(db, parsed ?? {});
    }),
  };
}

export function registerMetricasIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createMetricasHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
