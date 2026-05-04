import type Database from 'better-sqlite3';
import type { IpcMain } from 'electron';
import { z } from 'zod';
import type { Result } from '@shared/types/ipc';
import type { ReportePeriodo } from '@shared/types/models';
import { getReportePeriodo } from '../services/reportes.service';
import { safe } from './_result';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const reporteSchema = z.object({ desde: isoDate, hasta: isoDate });

export interface ReportesHandlers {
  'reportes:periodo': (input: unknown) => Promise<Result<ReportePeriodo>>;
}

export function createReportesHandlers(db: Database.Database): ReportesHandlers {
  return {
    'reportes:periodo': safe(async (input: unknown) => {
      const data = reporteSchema.parse(input);
      return getReportePeriodo(db, data);
    }),
  };
}

export function registerReportesIpc(ipcMain: IpcMain, db: Database.Database): void {
  const handlers = createReportesHandlers(db);
  for (const [channel, handler] of Object.entries(handlers)) {
    ipcMain.handle(channel, (_event, input) => handler(input));
  }
}
